//! Foundation tests: constructor/token configuration, storage round-trips,
//! composite-key isolation, request-id allocation, missing-record errors,
//! read-only purity, and the accounting type's checked-arithmetic
//! assumptions. There is no spend/approve/reclaim logic yet, so there is
//! nothing to test beyond the foundation itself.

use soroban_sdk::{
    testutils::{Address as _, Ledger as _},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Env, String, Vec,
};

use crate::errors::ContractError;
use crate::storage::{self, DataKey};
use crate::types::{BridgeMeta, Bucket, BucketInput, RequestStatus, Rule, SpendRequest};
use crate::{PurposeVaultContract, PurposeVaultContractClient};

/// Registers the contract against an `Env` the caller already owns (so the
/// client's borrow of `env` stays valid for the whole test), and returns
/// the client plus the two addresses tests most often need.
///
/// `usdc` is a *real* Stellar Asset Contract deployed into the test
/// environment (`register_stellar_asset_contract_v2`) — the actual native
/// token implementation, not a mock — so `create_bridge`'s token transfer
/// is exercised for real in every test that uses this helper.
fn setup(env: &Env) -> (PurposeVaultContractClient<'_>, Address, Address) {
    let token_admin = Address::generate(env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let usdc = sac.address();
    let contract_id = env.register(PurposeVaultContract, (&usdc,));
    let client = PurposeVaultContractClient::new(env, &contract_id);
    (client, contract_id, usdc)
}

/// Mints `amount` of the (real, test-deployed) USDC SAC to `to`.
fn mint(env: &Env, usdc: &Address, to: &Address, amount: i128) {
    StellarAssetClient::new(env, usdc).mint(to, &amount);
}

fn sample_bucket(env: &Env, bucket_id: u32, allocated: i128) -> Bucket {
    Bucket {
        bucket_id,
        name: String::from_str(env, "Groceries"),
        category: String::from_str(env, "essentials"),
        rule: Rule::Free,
        allocated,
        remaining: allocated,
        spent_total: 0,
        reclaimed_total: 0,
        daily_limit: None,
        daily_spent: 0,
        daily_window_start: 0,
        expiry: None,
        reclaimed: false,
        merchant_allowlist: vec![env],
        local_currency: String::from_str(env, "USD"),
    }
}

// ---- 1. Contract initialization --------------------------------------------

#[test]
fn contract_initializes_without_panicking() {
    let env = Env::default();
    let _ = setup(&env);
}

// ---- 2. USDC token configuration storage and retrieval ---------------------

#[test]
fn constructor_stores_and_retrieves_usdc_token() {
    let env = Env::default();
    let (client, _contract_id, usdc) = setup(&env);
    assert_eq!(client.usdc_token(), usdc);
}

#[test]
fn usdc_token_readable_directly_from_storage_helper() {
    let env = Env::default();
    let (_client, contract_id, usdc) = setup(&env);
    let read_back = env.as_contract(&contract_id, || storage::get_usdc_token(&env));
    assert_eq!(read_back, Ok(usdc));
}

// ---- 3. Bridge metadata storage round-trip ---------------------------------

#[test]
fn bridge_meta_round_trips() {
    let env = Env::default();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    env.as_contract(&contract_id, || {
        let meta = BridgeMeta {
            bridge_id: 1,
            sender: sender.clone(),
            recipient: recipient.clone(),
            token: usdc.clone(),
            bucket_count: 2,
            created_at: env.ledger().timestamp(),
        };
        storage::write_bridge_meta(&env, 1, &meta);

        let read_back = storage::read_bridge_meta(&env, 1).unwrap();
        assert_eq!(read_back, meta);
    });
}

// ---- 4. Bucket storage round-trip ------------------------------------------

#[test]
fn bucket_round_trips() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        let bucket = sample_bucket(&env, 0, 1_000);
        storage::write_bucket(&env, 1, 0, &bucket);

        let read_back = storage::read_bucket(&env, 1, 0).unwrap();
        assert_eq!(read_back, bucket);
    });
}

// ---- 5. Request storage round-trip -----------------------------------------

#[test]
fn spend_request_round_trips() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    env.as_contract(&contract_id, || {
        let request = crate::types::SpendRequest {
            request_id: 1,
            bridge_id: 1,
            bucket_id: 0,
            recipient: recipient.clone(),
            destination: destination.clone(),
            amount: 500,
            memo: String::from_str(&env, "rent"),
            status: crate::types::RequestStatus::Pending,
            created_at: env.ledger().timestamp(),
        };
        storage::write_spend_request(&env, 1, 1, &request);

        let read_back = storage::read_spend_request(&env, 1, 1).unwrap();
        assert_eq!(read_back, request);
    });
}

// ---- 6. Composite-key isolation between bridges ----------------------------

#[test]
fn bridge_meta_is_isolated_by_bridge_id() {
    let env = Env::default();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    env.as_contract(&contract_id, || {
        let meta_1 = BridgeMeta {
            bridge_id: 1,
            sender: sender.clone(),
            recipient: recipient.clone(),
            token: usdc.clone(),
            bucket_count: 1,
            created_at: 100,
        };
        let meta_2 = BridgeMeta {
            bridge_id: 2,
            sender: sender.clone(),
            recipient: recipient.clone(),
            token: usdc.clone(),
            bucket_count: 9,
            created_at: 200,
        };
        storage::write_bridge_meta(&env, 1, &meta_1);
        storage::write_bridge_meta(&env, 2, &meta_2);

        assert_eq!(storage::read_bridge_meta(&env, 1).unwrap(), meta_1);
        assert_eq!(storage::read_bridge_meta(&env, 2).unwrap(), meta_2);
        assert_ne!(
            storage::read_bridge_meta(&env, 1).unwrap(),
            storage::read_bridge_meta(&env, 2).unwrap()
        );
    });
}

// ---- 7. Composite-key isolation between buckets ----------------------------

#[test]
fn buckets_are_isolated_by_bridge_and_bucket_id() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        let bucket_1_0 = sample_bucket(&env, 0, 100);
        let bucket_1_1 = sample_bucket(&env, 1, 200);
        let bucket_2_0 = sample_bucket(&env, 0, 300);

        storage::write_bucket(&env, 1, 0, &bucket_1_0);
        storage::write_bucket(&env, 1, 1, &bucket_1_1);
        storage::write_bucket(&env, 2, 0, &bucket_2_0);

        assert_eq!(storage::read_bucket(&env, 1, 0).unwrap(), bucket_1_0);
        assert_eq!(storage::read_bucket(&env, 1, 1).unwrap(), bucket_1_1);
        assert_eq!(storage::read_bucket(&env, 2, 0).unwrap(), bucket_2_0);
        // Same bucket_id (0) under different bridges must not collide.
        assert_ne!(
            storage::read_bucket(&env, 1, 0).unwrap(),
            storage::read_bucket(&env, 2, 0).unwrap()
        );
    });
}

// ---- 8. Composite-key isolation between spending requests ------------------

#[test]
fn spend_requests_are_isolated_by_bridge_and_request_id() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    env.as_contract(&contract_id, || {
        let make = |bridge_id: u64, request_id: u64, amount: i128| crate::types::SpendRequest {
            request_id,
            bridge_id,
            bucket_id: 0,
            recipient: recipient.clone(),
            destination: destination.clone(),
            amount,
            memo: String::from_str(&env, "memo"),
            status: crate::types::RequestStatus::Pending,
            created_at: 0,
        };

        let req_1_1 = make(1, 1, 10);
        let req_1_2 = make(1, 2, 20);
        let req_2_1 = make(2, 1, 30);

        storage::write_spend_request(&env, 1, 1, &req_1_1);
        storage::write_spend_request(&env, 1, 2, &req_1_2);
        storage::write_spend_request(&env, 2, 1, &req_2_1);

        assert_eq!(storage::read_spend_request(&env, 1, 1).unwrap(), req_1_1);
        assert_eq!(storage::read_spend_request(&env, 1, 2).unwrap(), req_1_2);
        // Same request_id (1) under a different bridge must not collide.
        assert_eq!(storage::read_spend_request(&env, 2, 1).unwrap(), req_2_1);
        assert_ne!(
            storage::read_spend_request(&env, 1, 1).unwrap(),
            storage::read_spend_request(&env, 2, 1).unwrap()
        );
    });
}

// ---- 9. Request ID increment and overflow handling -------------------------

#[test]
fn request_ids_increment_monotonically() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        assert_eq!(storage::next_request_id(&env).unwrap(), 1);
        assert_eq!(storage::next_request_id(&env).unwrap(), 2);
        assert_eq!(storage::next_request_id(&env).unwrap(), 3);
    });
}

#[test]
fn request_id_overflow_is_reported_not_wrapped() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        // Force the counter to the maximum, bypassing the helper on purpose
        // to simulate "one allocation away from overflow" without needing
        // u64::MAX calls to get there.
        env.storage()
            .persistent()
            .set(&DataKey::RequestCounter, &u64::MAX);

        let result = storage::next_request_id(&env);
        assert_eq!(result, Err(ContractError::ArithmeticOverflow));

        // And the counter must be left unchanged by the failed attempt, not
        // corrupted into some wrapped value.
        let unchanged: u64 = env
            .storage()
            .persistent()
            .get(&DataKey::RequestCounter)
            .unwrap();
        assert_eq!(unchanged, u64::MAX);
    });
}

// ---- 10. Missing bridge, bucket and request errors -------------------------

#[test]
fn missing_bridge_is_a_controlled_error() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        assert_eq!(
            storage::read_bridge_meta(&env, 999),
            Err(ContractError::BridgeNotFound)
        );
    });
}

#[test]
fn missing_bucket_is_a_controlled_error() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        assert_eq!(
            storage::read_bucket(&env, 1, 0),
            Err(ContractError::BucketNotFound)
        );
    });
}

#[test]
fn missing_spend_request_is_a_controlled_error() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        assert_eq!(
            storage::read_spend_request(&env, 1, 1),
            Err(ContractError::RequestNotFound)
        );
    });
}

// ---- 11. Read-only helpers do not modify storage ---------------------------

#[test]
fn failed_reads_do_not_create_records() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        let key = DataKey::Bucket(1, 0);
        assert!(!env.storage().persistent().has(&key));

        let result = storage::read_bucket(&env, 1, 0);
        assert_eq!(result, Err(ContractError::BucketNotFound));

        // The failed read must not have conjured a record into existence.
        assert!(!env.storage().persistent().has(&key));
    });
}

#[test]
fn successful_reads_do_not_mutate_the_stored_value() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        let bucket = sample_bucket(&env, 0, 1_000);
        storage::write_bucket(&env, 1, 0, &bucket);

        // Reading repeatedly must keep returning the exact same value.
        for _ in 0..3 {
            assert_eq!(storage::read_bucket(&env, 1, 0).unwrap(), bucket);
        }
    });
}

// ---- 12. Accounting type representation and checked arithmetic -------------

#[test]
fn bucket_accounting_invariant_holds_for_a_sample_bucket() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        let mut bucket = sample_bucket(&env, 0, 1_000);
        // Simulate what a future `spend` + `reclaim` would have done, using
        // only checked arithmetic, and assert the invariant documented in
        // `lib.rs` still holds:
        // allocated == remaining + spent_total + reclaimed_total.
        let spend_amount: i128 = 300;
        let reclaim_amount: i128 = 200;

        bucket.remaining = bucket.remaining.checked_sub(spend_amount).unwrap();
        bucket.spent_total = bucket.spent_total.checked_add(spend_amount).unwrap();

        bucket.remaining = bucket.remaining.checked_sub(reclaim_amount).unwrap();
        bucket.reclaimed_total = bucket.reclaimed_total.checked_add(reclaim_amount).unwrap();

        assert_eq!(
            bucket.allocated,
            bucket.remaining + bucket.spent_total + bucket.reclaimed_total
        );
        assert_eq!(bucket.remaining, 500);
    });
}

#[test]
fn financial_amounts_use_checked_arithmetic_not_wrapping() {
    // i128 is the amount type used throughout (never floating-point).
    // Overflow must be detectable, never silently wrapped.
    assert_eq!(i128::MAX.checked_add(1), None);
    assert_eq!(i128::MIN.checked_sub(1), None);
    assert_eq!(0i128.checked_sub(1), Some(-1));

    // u64 is used for the request-id counter and ledger timestamps.
    assert_eq!(u64::MAX.checked_add(1), None);
}

// =============================================================================
// create_bridge / get_bridge
//
// Validation-rejection tests call `PurposeVaultContract::create_bridge`
// directly (inside `env.as_contract`) rather than through the generated
// client's `try_create_bridge`, to get back a plain `Result<u64,
// ContractError>` instead of the client's doubly-nested
// `Result<Result<u64, _>, Result<ContractError, InvokeError>>` wrapper.
// Happy-path tests use the plain client methods, where panicking on an
// unexpected error is the desired behavior anyway.
// =============================================================================

fn bucket_input(env: &Env, name: &str, cap: i128) -> BucketInput {
    BucketInput {
        name: String::from_str(env, name),
        category: String::from_str(env, "essentials"),
        cap,
        rule: Rule::Free,
        daily_limit: None,
        expiry: None,
        local_currency: String::from_str(env, "USD"),
    }
}

fn one_bucket(env: &Env, cap: i128) -> Vec<BucketInput> {
    vec![env, bucket_input(env, "Groceries", cap)]
}

// ---- 1. Successful bridge creation ------------------------------------------

#[test]
fn create_bridge_succeeds_and_returns_the_new_bridge_id() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    mint(&env, &usdc, &sender, 10_000);

    let bridge_id = client.create_bridge(&sender, &recipient, &one_bucket(&env, 10_000));
    assert_eq!(bridge_id, 1);
}

// ---- 2. Sender authentication ----------------------------------------------

#[test]
#[should_panic]
fn create_bridge_requires_sender_authorization() {
    let env = Env::default();
    // Deliberately no `env.mock_all_auths()` — sender never authorizes this call.
    let (client, _contract_id, _usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    client.create_bridge(&sender, &recipient, &one_bucket(&env, 10_000));
}

// ---- 3. Invalid recipient ----------------------------------------------------

#[test]
fn create_bridge_rejects_the_contracts_own_address_as_recipient() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, _usdc) = setup(&env);
    let sender = Address::generate(&env);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::create_bridge(
            env.clone(),
            sender,
            contract_id.clone(),
            one_bucket(&env, 10_000),
        )
    });
    assert_eq!(result, Err(ContractError::InvalidRecipient));
}

// ---- 4. Empty bucket list ----------------------------------------------------

#[test]
fn create_bridge_rejects_an_empty_bucket_list() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, _usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::create_bridge(env.clone(), sender, recipient, Vec::new(&env))
    });
    assert_eq!(result, Err(ContractError::InvalidBucketConfig));
}

// ---- 5. Invalid or non-positive allocation ----------------------------------

#[test]
fn create_bridge_rejects_a_zero_cap() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, _usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::create_bridge(env.clone(), sender, recipient, one_bucket(&env, 0))
    });
    assert_eq!(result, Err(ContractError::InvalidAmount));
}

#[test]
fn create_bridge_rejects_a_negative_cap() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, _usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::create_bridge(env.clone(), sender, recipient, one_bucket(&env, -500))
    });
    assert_eq!(result, Err(ContractError::InvalidAmount));
}

// ---- 6. Duplicate bucket names -----------------------------------------------

#[test]
fn create_bridge_rejects_duplicate_bucket_names() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, _usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    let buckets = vec![
        &env,
        bucket_input(&env, "Groceries", 1_000),
        bucket_input(&env, "Groceries", 2_000),
    ];

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::create_bridge(env.clone(), sender, recipient, buckets)
    });
    assert_eq!(result, Err(ContractError::InvalidBucketConfig));
}

// ---- 7. Multiple buckets stored and retrieved correctly ----------------------

#[test]
fn create_bridge_stores_multiple_buckets_retrievable_via_get_bridge() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    mint(&env, &usdc, &sender, 62_500);

    let buckets = vec![
        &env,
        bucket_input(&env, "Groceries", 10_000),
        bucket_input(&env, "Rent", 50_000),
        bucket_input(&env, "Transit", 2_500),
    ];

    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);
    let bridge = client.get_bridge(&bridge_id);

    assert_eq!(bridge.meta.bridge_id, bridge_id);
    assert_eq!(bridge.meta.sender, sender);
    assert_eq!(bridge.meta.recipient, recipient);
    assert_eq!(bridge.meta.token, usdc);
    assert_eq!(bridge.meta.bucket_count, 3);
    assert_eq!(bridge.buckets.len(), 3);

    assert_eq!(
        bridge.buckets.get(0).unwrap().name,
        String::from_str(&env, "Groceries")
    );
    assert_eq!(bridge.buckets.get(0).unwrap().allocated, 10_000);
    assert_eq!(
        bridge.buckets.get(1).unwrap().name,
        String::from_str(&env, "Rent")
    );
    assert_eq!(bridge.buckets.get(1).unwrap().allocated, 50_000);
    assert_eq!(
        bridge.buckets.get(2).unwrap().name,
        String::from_str(&env, "Transit")
    );
    assert_eq!(bridge.buckets.get(2).unwrap().allocated, 2_500);
}

// ---- 8. Unique bridge IDs across multiple creations --------------------------

#[test]
fn bridge_ids_are_unique_across_multiple_creations() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    mint(&env, &usdc, &sender, 6_000);

    let id_1 = client.create_bridge(&sender, &recipient, &one_bucket(&env, 1_000));
    let id_2 = client.create_bridge(&sender, &recipient, &one_bucket(&env, 2_000));
    let id_3 = client.create_bridge(&sender, &recipient, &one_bucket(&env, 3_000));

    assert_eq!(id_1, 1);
    assert_eq!(id_2, 2);
    assert_eq!(id_3, 3);
}

// ---- 9. Missing bridge retrieval ----------------------------------------------

#[test]
fn get_bridge_on_a_nonexistent_bridge_returns_bridge_not_found() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, _usdc) = setup(&env);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::get_bridge(env.clone(), 999)
    });
    assert_eq!(result, Err(ContractError::BridgeNotFound));
}

// ---- 10. Accounting invariant immediately after creation ----------------------

#[test]
fn accounting_invariant_holds_immediately_after_creation() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    mint(&env, &usdc, &sender, 42_000);

    let bridge_id = client.create_bridge(&sender, &recipient, &one_bucket(&env, 42_000));
    let bridge = client.get_bridge(&bridge_id);
    let bucket = bridge.buckets.get(0).unwrap();

    assert_eq!(bucket.allocated, 42_000);
    assert_eq!(bucket.remaining, 42_000);
    assert_eq!(bucket.spent_total, 0);
    assert_eq!(bucket.reclaimed_total, 0);
    assert_eq!(
        bucket.allocated,
        bucket.remaining + bucket.spent_total + bucket.reclaimed_total
    );
}

// ---- 11. Allocation overflow ----------------------------------------------------

#[test]
fn create_bridge_rejects_total_allocation_overflow() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, _usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    // Two buckets whose caps individually fit in i128 but whose sum overflows.
    let buckets = vec![
        &env,
        bucket_input(&env, "A", i128::MAX),
        bucket_input(&env, "B", 1),
    ];

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::create_bridge(env.clone(), sender, recipient, buckets)
    });
    assert_eq!(result, Err(ContractError::ArithmeticOverflow));
}

// ---- 12. Deterministic bucket ordering -------------------------------------------

#[test]
fn get_bridge_returns_buckets_in_deterministic_ascending_order() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    mint(&env, &usdc, &sender, 600);

    let buckets = vec![
        &env,
        bucket_input(&env, "First", 100),
        bucket_input(&env, "Second", 200),
        bucket_input(&env, "Third", 300),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    // Call get_bridge twice; both calls must return buckets in the same
    // 0, 1, 2 order every time (not, e.g., insertion-order-dependent or
    // storage-iteration-order-dependent).
    for _ in 0..2 {
        let bridge = client.get_bridge(&bridge_id);
        assert_eq!(bridge.buckets.get(0).unwrap().bucket_id, 0);
        assert_eq!(bridge.buckets.get(1).unwrap().bucket_id, 1);
        assert_eq!(bridge.buckets.get(2).unwrap().bucket_id, 2);
        assert_eq!(
            bridge.buckets.get(0).unwrap().name,
            String::from_str(&env, "First")
        );
        assert_eq!(
            bridge.buckets.get(1).unwrap().name,
            String::from_str(&env, "Second")
        );
        assert_eq!(
            bridge.buckets.get(2).unwrap().name,
            String::from_str(&env, "Third")
        );
    }
}

// ---- 13. Read-only retrieval does not change stored values -----------------------

#[test]
fn get_bridge_does_not_mutate_stored_values_across_repeated_calls() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    mint(&env, &usdc, &sender, 7_777);

    let bridge_id = client.create_bridge(&sender, &recipient, &one_bucket(&env, 7_777));

    let first = client.get_bridge(&bridge_id);
    let second = client.get_bridge(&bridge_id);
    let third = client.get_bridge(&bridge_id);

    assert_eq!(first, second);
    assert_eq!(second, third);
    assert_eq!(first.buckets.get(0).unwrap().remaining, 7_777);
    assert_eq!(third.buckets.get(0).unwrap().remaining, 7_777);
}

// =============================================================================
// Task 2.1: real USDC escrow funding
//
// `setup()`/`mint()` now use a real, test-deployed Stellar Asset Contract
// (see their doc comments) — the actual native token implementation, not a
// mock — so these tests exercise `create_bridge`'s `token.transfer(...)`
// call for real.
// =============================================================================

// ---- Successful funding: exact amounts on both sides, multi-bucket --------------

#[test]
fn create_bridge_transfers_exactly_the_total_allocation_from_sender_to_contract() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 100_000);
    let sender_before = token.balance(&sender);
    let contract_before = token.balance(&contract_id);

    // Multiple buckets: this also verifies the combined amount transferred
    // is the *sum* of every bucket's cap, not e.g. just the last one.
    let buckets = vec![
        &env,
        bucket_input(&env, "Groceries", 10_000),
        bucket_input(&env, "Rent", 50_000),
        bucket_input(&env, "Transit", 2_500),
    ];
    let total: i128 = 10_000 + 50_000 + 2_500;

    client.create_bridge(&sender, &recipient, &buckets);

    assert_eq!(token.balance(&sender), sender_before - total);
    assert_eq!(token.balance(&contract_id), contract_before + total);
}

// ---- Insufficient sender balance rejects creation --------------------------------

#[test]
#[should_panic]
fn create_bridge_panics_on_insufficient_sender_balance() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    // Sender has less than the bucket requires.
    mint(&env, &usdc, &sender, 100);

    client.create_bridge(&sender, &recipient, &one_bucket(&env, 10_000));
}

// ---- Failed transfer does not leave a bridge record, and balances are untouched ---

#[test]
fn failed_transfer_leaves_no_bridge_record_and_does_not_move_balances() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 100);
    let sender_before = token.balance(&sender);
    let contract_before = token.balance(&contract_id);

    let buckets = one_bucket(&env, 10_000); // more than sender's balance
    let panicked = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        client.create_bridge(&sender, &recipient, &buckets)
    }))
    .is_err();
    assert!(
        panicked,
        "create_bridge should have panicked on insufficient balance"
    );

    // Soroban rolls back every storage write from a failed top-level
    // invocation, so no bridge should exist and no balance should have moved.
    assert_eq!(token.balance(&sender), sender_before);
    assert_eq!(token.balance(&contract_id), contract_before);

    let get_result = env.as_contract(&contract_id, || {
        PurposeVaultContract::get_bridge(env.clone(), 1)
    });
    assert_eq!(get_result, Err(ContractError::BridgeNotFound));
}

// ---- Failed validation does not transfer tokens ----------------------------------

#[test]
fn failed_validation_does_not_transfer_any_tokens() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 50_000);
    let sender_before = token.balance(&sender);
    let contract_before = token.balance(&contract_id);

    // A zero cap fails validation before the transfer is ever attempted.
    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::create_bridge(
            env.clone(),
            sender.clone(),
            recipient,
            one_bucket(&env, 0),
        )
    });
    assert_eq!(result, Err(ContractError::InvalidAmount));

    assert_eq!(token.balance(&sender), sender_before);
    assert_eq!(token.balance(&contract_id), contract_before);
}

// =============================================================================
// Task 3: spend / request_spend / approve_spend / set_allowlist
// =============================================================================

fn bucket_input_full(
    env: &Env,
    name: &str,
    cap: i128,
    rule: Rule,
    daily_limit: Option<i128>,
    expiry: Option<u64>,
) -> BucketInput {
    BucketInput {
        name: String::from_str(env, name),
        category: String::from_str(env, "essentials"),
        cap,
        rule,
        daily_limit,
        expiry,
        local_currency: String::from_str(env, "USD"),
    }
}

// ---- Direct spending --------------------------------------------------------

#[test]
fn spend_free_bucket_succeeds_with_exact_balance_changes() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 10_000);
    let bridge_id = client.create_bridge(&sender, &recipient, &one_bucket(&env, 10_000));

    let contract_before = token.balance(&contract_id);
    let dest_before = token.balance(&destination);

    client.spend(&recipient, &bridge_id, &0u32, &destination, &4_000);

    assert_eq!(token.balance(&contract_id), contract_before - 4_000);
    assert_eq!(token.balance(&destination), dest_before + 4_000);

    let bridge = client.get_bridge(&bridge_id);
    let bucket = bridge.buckets.get(0).unwrap();
    assert_eq!(bucket.remaining, 6_000);
    assert_eq!(bucket.spent_total, 4_000);
    assert_eq!(
        bucket.allocated,
        bucket.remaining + bucket.spent_total + bucket.reclaimed_total
    );
}

#[test]
fn spend_merchant_locked_succeeds_for_allowed_merchant() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let merchant = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 5_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Store", 5_000, Rule::MerchantLocked, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);
    client.set_allowlist(&recipient, &bridge_id, &0u32, &vec![&env, merchant.clone()]);

    let contract_before = token.balance(&contract_id);
    client.spend(&recipient, &bridge_id, &0u32, &merchant, &2_000);

    assert_eq!(token.balance(&contract_id), contract_before - 2_000);
    assert_eq!(token.balance(&merchant), 2_000);
}

#[test]
fn spend_merchant_locked_rejects_unapproved_merchant() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let merchant = Address::generate(&env);
    let unapproved = Address::generate(&env);

    mint(&env, &usdc, &sender, 5_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Store", 5_000, Rule::MerchantLocked, None, None),
    ];
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(env.clone(), sender, recipient.clone(), buckets)
        })
        .unwrap();
    env.as_contract(&contract_id, || {
        PurposeVaultContract::set_allowlist(
            env.clone(),
            recipient.clone(),
            bridge_id,
            0,
            vec![&env, merchant],
        )
    })
    .unwrap();

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(env.clone(), recipient, bridge_id, 0, unapproved, 1_000)
    });
    assert_eq!(result, Err(ContractError::InvalidMerchant));
}

#[test]
fn spend_rejects_direct_spend_on_approval_required_bucket() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 5_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Rent", 5_000, Rule::ApprovalRequired, None, None),
    ];
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(env.clone(), sender, recipient.clone(), buckets)
        })
        .unwrap();

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(env.clone(), recipient, bridge_id, 0, destination, 1_000)
    });
    assert_eq!(result, Err(ContractError::InvalidBucketConfig));
}

#[test]
fn spend_rejects_caller_who_is_not_the_bridges_recipient() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let impostor = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(
                env.clone(),
                sender,
                recipient,
                one_bucket(&env, 10_000),
            )
        })
        .unwrap();

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(env.clone(), impostor, bridge_id, 0, destination, 1_000)
    });
    assert_eq!(result, Err(ContractError::Unauthorized));
}

#[test]
fn spend_rejects_amount_exceeding_remaining_balance() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 1_000);
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(
                env.clone(),
                sender,
                recipient.clone(),
                one_bucket(&env, 1_000),
            )
        })
        .unwrap();

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(env.clone(), recipient, bridge_id, 0, destination, 5_000)
    });
    assert_eq!(result, Err(ContractError::InsufficientBalance));
}

#[test]
fn spend_rejects_expired_bucket() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Trip", 10_000, Rule::Free, None, Some(now + 100)),
    ];
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(env.clone(), sender, recipient.clone(), buckets)
        })
        .unwrap();

    env.ledger().set_timestamp(now + 200);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(env.clone(), recipient, bridge_id, 0, destination, 1_000)
    });
    assert_eq!(result, Err(ContractError::BucketExpired));
}

#[test]
fn spend_enforces_daily_limit() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 100_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Daily", 100_000, Rule::Free, Some(10_000), None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    client.spend(&recipient, &bridge_id, &0u32, &destination, &7_000);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(env.clone(), recipient, bridge_id, 0, destination, 4_000)
    });
    assert_eq!(result, Err(ContractError::ExceededSpendingLimit));
}

// ---- Allowlist ---------------------------------------------------------------

#[test]
fn set_allowlist_recipient_can_configure() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let merchant_1 = Address::generate(&env);
    let merchant_2 = Address::generate(&env);

    mint(&env, &usdc, &sender, 5_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Store", 5_000, Rule::MerchantLocked, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    client.set_allowlist(
        &recipient,
        &bridge_id,
        &0u32,
        &vec![&env, merchant_1.clone(), merchant_2.clone()],
    );

    let bridge = client.get_bridge(&bridge_id);
    let bucket = bridge.buckets.get(0).unwrap();
    assert_eq!(bucket.merchant_allowlist.len(), 2);
    assert_eq!(bucket.merchant_allowlist.get(0).unwrap(), merchant_1);
    assert_eq!(bucket.merchant_allowlist.get(1).unwrap(), merchant_2);
}

#[test]
fn set_allowlist_rejects_caller_who_is_not_the_bridges_recipient() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let impostor = Address::generate(&env);
    let merchant = Address::generate(&env);

    mint(&env, &usdc, &sender, 5_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Store", 5_000, Rule::MerchantLocked, None, None),
    ];
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(env.clone(), sender, recipient, buckets)
        })
        .unwrap();

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::set_allowlist(
            env.clone(),
            impostor,
            bridge_id,
            0,
            vec![&env, merchant],
        )
    });
    assert_eq!(result, Err(ContractError::Unauthorized));
}

#[test]
fn set_allowlist_rejects_a_bucket_that_is_not_merchant_locked() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let merchant = Address::generate(&env);

    mint(&env, &usdc, &sender, 5_000);
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(
                env.clone(),
                sender,
                recipient.clone(),
                one_bucket(&env, 5_000),
            )
        })
        .unwrap();

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::set_allowlist(
            env.clone(),
            recipient,
            bridge_id,
            0,
            vec![&env, merchant],
        )
    });
    assert_eq!(result, Err(ContractError::InvalidBucketConfig));
}

#[test]
fn set_allowlist_rejects_duplicate_merchants() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let merchant = Address::generate(&env);

    mint(&env, &usdc, &sender, 5_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Store", 5_000, Rule::MerchantLocked, None, None),
    ];
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(env.clone(), sender, recipient.clone(), buckets)
        })
        .unwrap();

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::set_allowlist(
            env.clone(),
            recipient,
            bridge_id,
            0,
            vec![&env, merchant.clone(), merchant],
        )
    });
    assert_eq!(result, Err(ContractError::InvalidBucketConfig));
}

#[test]
fn set_allowlist_enforces_max_size() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    mint(&env, &usdc, &sender, 5_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Store", 5_000, Rule::MerchantLocked, None, None),
    ];
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(env.clone(), sender, recipient.clone(), buckets)
        })
        .unwrap();

    // One more than MAX_ALLOWLIST_SIZE (20).
    let mut too_many: Vec<Address> = Vec::new(&env);
    for _ in 0..21 {
        too_many.push_back(Address::generate(&env));
    }

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::set_allowlist(env.clone(), recipient, bridge_id, 0, too_many)
    });
    assert_eq!(result, Err(ContractError::InvalidBucketConfig));
}

// ---- Approval flow -------------------------------------------------------------

#[test]
fn request_spend_creates_a_pending_request() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Rent", 10_000, Rule::ApprovalRequired, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    let request_id = client.request_spend(
        &recipient,
        &bridge_id,
        &0u32,
        &destination,
        &3_000,
        &String::from_str(&env, "rent"),
    );

    let request: SpendRequest = env
        .as_contract(&contract_id, || {
            storage::read_spend_request(&env, bridge_id, request_id)
        })
        .unwrap();
    assert_eq!(request.status, RequestStatus::Pending);
    assert_eq!(request.amount, 3_000);
    assert_eq!(request.destination, destination);
    assert_eq!(request.bucket_id, 0);
}

#[test]
fn request_spend_does_not_transfer_tokens() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 10_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Rent", 10_000, Rule::ApprovalRequired, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    let contract_before = token.balance(&contract_id);
    let dest_before = token.balance(&destination);

    client.request_spend(
        &recipient,
        &bridge_id,
        &0u32,
        &destination,
        &3_000,
        &String::from_str(&env, "rent"),
    );

    assert_eq!(token.balance(&contract_id), contract_before);
    assert_eq!(token.balance(&destination), dest_before);
}

#[test]
fn approve_spend_only_sender_can_approve() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);
    let impostor = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Rent", 10_000, Rule::ApprovalRequired, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);
    let request_id = client.request_spend(
        &recipient,
        &bridge_id,
        &0u32,
        &destination,
        &3_000,
        &String::from_str(&env, "rent"),
    );

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::approve_spend(env.clone(), impostor, bridge_id, request_id)
    });
    assert_eq!(result, Err(ContractError::Unauthorized));
}

#[test]
fn approve_spend_executes_pending_request_exactly_once_with_correct_amount() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 10_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Rent", 10_000, Rule::ApprovalRequired, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);
    let request_id = client.request_spend(
        &recipient,
        &bridge_id,
        &0u32,
        &destination,
        &3_000,
        &String::from_str(&env, "rent"),
    );

    let contract_before = token.balance(&contract_id);

    client.approve_spend(&sender, &bridge_id, &request_id);

    assert_eq!(token.balance(&contract_id), contract_before - 3_000);
    assert_eq!(token.balance(&destination), 3_000);

    let request: SpendRequest = env
        .as_contract(&contract_id, || {
            storage::read_spend_request(&env, bridge_id, request_id)
        })
        .unwrap();
    assert_eq!(request.status, RequestStatus::Executed);

    let bridge = client.get_bridge(&bridge_id);
    let bucket = bridge.buckets.get(0).unwrap();
    assert_eq!(bucket.remaining, 7_000);
    assert_eq!(bucket.spent_total, 3_000);
    assert_eq!(
        bucket.allocated,
        bucket.remaining + bucket.spent_total + bucket.reclaimed_total
    );

    // Duplicate approval of the same, now-Executed request must be rejected.
    let replay = env.as_contract(&contract_id, || {
        PurposeVaultContract::approve_spend(env.clone(), sender, bridge_id, request_id)
    });
    assert_eq!(replay, Err(ContractError::RequestAlreadyProcessed));
}

#[test]
fn approve_spend_rejects_a_nonexistent_request() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(
                env.clone(),
                sender.clone(),
                recipient,
                one_bucket(&env, 10_000),
            )
        })
        .unwrap();

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::approve_spend(env.clone(), sender, bridge_id, 999)
    });
    assert_eq!(result, Err(ContractError::RequestNotFound));
}

#[test]
fn approve_spend_rejects_a_request_whose_bucket_expired_before_approval() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(
            &env,
            "Rent",
            10_000,
            Rule::ApprovalRequired,
            None,
            Some(now + 1_000),
        ),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);
    let request_id = client.request_spend(
        &recipient,
        &bridge_id,
        &0u32,
        &destination,
        &3_000,
        &String::from_str(&env, "rent"),
    );

    // The bucket was not expired when the request was created, but is by
    // the time the sender gets around to approving it.
    env.ledger().set_timestamp(now + 2_000);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::approve_spend(env.clone(), sender, bridge_id, request_id)
    });
    assert_eq!(result, Err(ContractError::BucketExpired));
}

#[test]
fn approve_spend_failed_approval_leaves_request_and_accounting_unchanged() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Rent", 10_000, Rule::ApprovalRequired, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    // Two requests, each individually within `remaining` (10_000) at the
    // time they were created — this is exactly the "multiple requests"
    // scenario: neither request, by itself, can tell that together they'd
    // overspend the bucket.
    let request_a = client.request_spend(
        &recipient,
        &bridge_id,
        &0u32,
        &destination,
        &6_000,
        &String::from_str(&env, "a"),
    );
    let request_b = client.request_spend(
        &recipient,
        &bridge_id,
        &0u32,
        &destination,
        &6_000,
        &String::from_str(&env, "b"),
    );

    // Approving A succeeds and leaves remaining = 4_000.
    client.approve_spend(&sender, &bridge_id, &request_a);

    // Approving B must now fail — 6_000 > the 4_000 actually remaining —
    // even though B looked perfectly valid when it was created.
    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::approve_spend(env.clone(), sender, bridge_id, request_b)
    });
    assert_eq!(result, Err(ContractError::InsufficientBalance));

    // The failed approval must not have changed anything: B is still
    // Pending, and the bucket's accounting reflects only A's execution.
    let request_b_after: SpendRequest = env
        .as_contract(&contract_id, || {
            storage::read_spend_request(&env, bridge_id, request_b)
        })
        .unwrap();
    assert_eq!(request_b_after.status, RequestStatus::Pending);

    let bridge = client.get_bridge(&bridge_id);
    let bucket = bridge.buckets.get(0).unwrap();
    assert_eq!(bucket.remaining, 4_000);
    assert_eq!(bucket.spent_total, 6_000);
    assert_eq!(
        bucket.allocated,
        bucket.remaining + bucket.spent_total + bucket.reclaimed_total
    );
}

#[test]
fn multiple_approved_requests_cannot_exceed_the_daily_limit() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 100_000);
    let buckets = vec![
        &env,
        bucket_input_full(
            &env,
            "Daily",
            100_000,
            Rule::ApprovalRequired,
            Some(10_000),
            None,
        ),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    // Each request is well within the bucket's overall remaining
    // allocation (100_000) and, individually, within the daily limit
    // (10_000) — only their *combined* approval crosses it.
    let request_a = client.request_spend(
        &recipient,
        &bridge_id,
        &0u32,
        &destination,
        &6_000,
        &String::from_str(&env, "a"),
    );
    let request_b = client.request_spend(
        &recipient,
        &bridge_id,
        &0u32,
        &destination,
        &6_000,
        &String::from_str(&env, "b"),
    );

    client.approve_spend(&sender, &bridge_id, &request_a);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::approve_spend(env.clone(), sender, bridge_id, request_b)
    });
    assert_eq!(result, Err(ContractError::ExceededSpendingLimit));
}

// ---- Accounting --------------------------------------------------------------

#[test]
fn contract_balance_reconciles_with_remaining_after_a_spend() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 10_000);
    let bridge_id = client.create_bridge(&sender, &recipient, &one_bucket(&env, 10_000));
    client.spend(&recipient, &bridge_id, &0u32, &destination, &4_000);

    let bridge = client.get_bridge(&bridge_id);
    let bucket = bridge.buckets.get(0).unwrap();

    // Single bridge, single bucket: whatever the contract still holds must
    // equal exactly what's left of this bucket — spent funds genuinely
    // left custody, they weren't just marked spent on paper.
    assert_eq!(token.balance(&contract_id), bucket.remaining);
    assert_eq!(bucket.remaining, 6_000);
}

// =============================================================================
// Task 4: reclaim / quote_local
// =============================================================================

// ---- Reclaim -----------------------------------------------------------------

#[test]
fn reclaim_sender_succeeds_after_expiry_with_exact_balance_changes() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 10_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Trip", 10_000, Rule::Free, None, Some(now + 100)),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    env.ledger().set_timestamp(now + 200);

    let contract_before = token.balance(&contract_id);
    let sender_before = token.balance(&sender);

    client.reclaim(&sender, &bridge_id, &0u32);

    assert_eq!(token.balance(&contract_id), contract_before - 10_000);
    assert_eq!(token.balance(&sender), sender_before + 10_000);

    let bridge = client.get_bridge(&bridge_id);
    let bucket = bridge.buckets.get(0).unwrap();
    assert_eq!(bucket.remaining, 0);
    assert_eq!(bucket.reclaimed_total, 10_000);
    assert!(bucket.reclaimed);
    assert_eq!(
        bucket.allocated,
        bucket.remaining + bucket.spent_total + bucket.reclaimed_total
    );
}

#[test]
fn reclaim_rejects_a_caller_who_is_not_the_bridges_sender() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let impostor = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Trip", 10_000, Rule::Free, None, Some(now + 100)),
    ];
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(env.clone(), sender, recipient, buckets)
        })
        .unwrap();
    env.ledger().set_timestamp(now + 200);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::reclaim(env.clone(), impostor, bridge_id, 0)
    });
    assert_eq!(result, Err(ContractError::Unauthorized));
}

#[test]
fn reclaim_rejects_the_recipient() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Trip", 10_000, Rule::Free, None, Some(now + 100)),
    ];
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(env.clone(), sender, recipient.clone(), buckets)
        })
        .unwrap();
    env.ledger().set_timestamp(now + 200);

    // The recipient is a real, legitimate party on this bridge — just not
    // the one `reclaim` is for.
    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::reclaim(env.clone(), recipient, bridge_id, 0)
    });
    assert_eq!(result, Err(ContractError::Unauthorized));
}

#[test]
fn reclaim_before_expiry_is_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Trip", 10_000, Rule::Free, None, Some(now + 1_000)),
    ];
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(env.clone(), sender.clone(), recipient, buckets)
        })
        .unwrap();

    // Still before expiry.
    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::reclaim(env.clone(), sender, bridge_id, 0)
    });
    assert_eq!(result, Err(ContractError::BucketNotYetExpired));
}

#[test]
fn reclaim_rejects_a_bucket_with_no_expiry() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let bridge_id = env
        .as_contract(&contract_id, || {
            PurposeVaultContract::create_bridge(
                env.clone(),
                sender.clone(),
                recipient,
                one_bucket(&env, 10_000),
            )
        })
        .unwrap();

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::reclaim(env.clone(), sender, bridge_id, 0)
    });
    assert_eq!(result, Err(ContractError::InvalidBucketConfig));
}

#[test]
fn reclaim_rejects_a_repeated_attempt() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Trip", 10_000, Rule::Free, None, Some(now + 100)),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);
    env.ledger().set_timestamp(now + 200);

    client.reclaim(&sender, &bridge_id, &0u32);

    let bucket_after_first = client.get_bridge(&bridge_id).buckets.get(0).unwrap();

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::reclaim(env.clone(), sender, bridge_id, 0)
    });
    assert_eq!(result, Err(ContractError::BucketReclaimed));

    // The rejected second attempt must not have changed anything further.
    let bucket_after_second = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    assert_eq!(bucket_after_first, bucket_after_second);
}

#[test]
fn reclaim_on_a_partially_spent_bucket_returns_only_the_remainder() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 10_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Trip", 10_000, Rule::Free, None, Some(now + 100)),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    client.spend(&recipient, &bridge_id, &0u32, &destination, &3_000);
    env.ledger().set_timestamp(now + 200);

    let sender_before = token.balance(&sender);
    client.reclaim(&sender, &bridge_id, &0u32);

    // Only the 7_000 that was never spent comes back, not the full 10_000.
    assert_eq!(token.balance(&sender), sender_before + 7_000);

    let bucket = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    assert_eq!(bucket.remaining, 0);
    assert_eq!(bucket.spent_total, 3_000);
    assert_eq!(bucket.reclaimed_total, 7_000);
    assert_eq!(
        bucket.allocated,
        bucket.remaining + bucket.spent_total + bucket.reclaimed_total
    );
}

#[test]
fn reclaim_on_a_fully_spent_bucket_returns_nothing_but_still_closes_it() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 10_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Trip", 10_000, Rule::Free, None, Some(now + 100)),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    client.spend(&recipient, &bridge_id, &0u32, &destination, &10_000);
    env.ledger().set_timestamp(now + 200);

    let sender_before = token.balance(&sender);
    let contract_before = token.balance(&contract_id);

    client.reclaim(&sender, &bridge_id, &0u32);

    // Nothing left to transfer — balances are completely unchanged.
    assert_eq!(token.balance(&sender), sender_before);
    assert_eq!(token.balance(&contract_id), contract_before);

    let bucket = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    assert_eq!(bucket.remaining, 0);
    assert_eq!(bucket.spent_total, 10_000);
    assert_eq!(bucket.reclaimed_total, 0);
    assert!(bucket.reclaimed);

    // And a second attempt is still correctly rejected as a duplicate,
    // not silently allowed again just because the amount would be 0.
    let replay = env.as_contract(&contract_id, || {
        PurposeVaultContract::reclaim(env.clone(), sender, bridge_id, 0)
    });
    assert_eq!(replay, Err(ContractError::BucketReclaimed));
}

#[test]
fn reclaim_failed_attempt_leaves_accounting_completely_unchanged() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Trip", 10_000, Rule::Free, None, Some(now + 1_000)),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    let bucket_before = client.get_bridge(&bridge_id).buckets.get(0).unwrap();

    // Still before expiry — rejected.
    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::reclaim(env.clone(), sender, bridge_id, 0)
    });
    assert_eq!(result, Err(ContractError::BucketNotYetExpired));

    let bucket_after = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    assert_eq!(bucket_before, bucket_after);
}

// ---- Local quote ---------------------------------------------------------------

#[test]
fn convert_usdc_to_local_produces_the_documented_conversion() {
    let env = Env::default();
    let now = env.ledger().timestamp();

    // 1 whole USDC (10^7 base units, assuming 7 decimals for this test)
    // is worth 8450 local-currency smallest units (i.e. price = 8450).
    let usdc_decimals = 7u32;
    let price = 8_450i128;
    let usdc_amount = 10_000_000i128; // exactly 1 whole USDC

    let result = crate::convert_usdc_to_local(usdc_amount, usdc_decimals, price, now, now).unwrap();
    assert_eq!(result, 8_450);
}

#[test]
fn convert_usdc_to_local_rejects_zero_or_negative_price() {
    let env = Env::default();
    let now = env.ledger().timestamp();

    assert_eq!(
        crate::convert_usdc_to_local(10_000_000, 7, 0, now, now),
        Err(ContractError::InvalidOraclePrice)
    );
    assert_eq!(
        crate::convert_usdc_to_local(10_000_000, 7, -1, now, now),
        Err(ContractError::InvalidOraclePrice)
    );
}

#[test]
fn convert_usdc_to_local_rejects_a_stale_price() {
    let env = Env::default();
    let price_timestamp = env.ledger().timestamp();
    // MAX_ORACLE_STALENESS_SECONDS is 300; this reading is far older than that.
    let now = price_timestamp + 10_000;

    let result = crate::convert_usdc_to_local(10_000_000, 7, 8_450, price_timestamp, now);
    assert_eq!(result, Err(ContractError::StaleOraclePrice));
}

#[test]
fn convert_usdc_to_local_rejects_arithmetic_overflow() {
    let env = Env::default();
    let now = env.ledger().timestamp();

    // A deliberately absurd price that overflows i128 when multiplied by a
    // large USDC amount.
    let result = crate::convert_usdc_to_local(i128::MAX, 7, i128::MAX, now, now);
    assert_eq!(result, Err(ContractError::ArithmeticOverflow));
}

#[test]
fn quote_local_rejects_a_nonexistent_bridge() {
    let env = Env::default();
    env.mock_all_auths();
    let (_client, contract_id, _usdc) = setup(&env);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::quote_local(env.clone(), 999, 0)
    });
    assert_eq!(result, Err(ContractError::BridgeNotFound));
}

#[test]
fn quote_local_rejects_a_nonexistent_bucket() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    mint(&env, &usdc, &sender, 1_000);
    let bridge_id = client.create_bridge(&sender, &recipient, &one_bucket(&env, 1_000));

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::quote_local(env.clone(), bridge_id, 5)
    });
    assert_eq!(result, Err(ContractError::BucketNotFound));
}

#[test]
fn quote_local_fails_closed_with_no_oracle_configured_regardless_of_currency() {
    // There is no feed-mapping concept implemented (see quote_local's doc
    // comment: no real oracle exists to map currencies against), so the
    // property this test actually verifies is that the *absence* of any
    // oracle is handled identically and safely no matter which
    // `local_currency` a bucket was created with — it never silently
    // succeeds or behaves inconsistently.
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let mut inr_bucket = bucket_input_full(&env, "Trip", 5_000, Rule::Free, None, None);
    inr_bucket.local_currency = String::from_str(&env, "INR");
    let buckets = vec![&env, inr_bucket];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::quote_local(env.clone(), bridge_id, 0)
    });
    assert_eq!(result, Err(ContractError::MissingOraclePrice));

    // A second bridge, same check, with the default "USD" currency — the
    // failure must be identical regardless of which currency is involved.
    mint(&env, &usdc, &sender, 10_000);
    let bridge_id_usd = client.create_bridge(&sender, &recipient, &one_bucket(&env, 5_000));
    let result_usd = env.as_contract(&contract_id, || {
        PurposeVaultContract::quote_local(env.clone(), bridge_id_usd, 0)
    });
    assert_eq!(result_usd, Err(ContractError::MissingOraclePrice));
}

#[test]
fn quote_local_never_mutates_storage_or_balances() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 10_000);
    let bridge_id = client.create_bridge(&sender, &recipient, &one_bucket(&env, 10_000));

    let bucket_before = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    let sender_before = token.balance(&sender);
    let contract_before = token.balance(&contract_id);

    for _ in 0..3 {
        let result = env.as_contract(&contract_id, || {
            PurposeVaultContract::quote_local(env.clone(), bridge_id, 0)
        });
        assert_eq!(result, Err(ContractError::MissingOraclePrice));
    }

    let bucket_after = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    assert_eq!(bucket_before, bucket_after);
    assert_eq!(token.balance(&sender), sender_before);
    assert_eq!(token.balance(&contract_id), contract_before);
}

// =============================================================================
// Task 5 (security audit): regression tests for audit findings, plus the
// cross-cutting isolation / boundary / aggregate-solvency coverage the
// audit identified as missing.
// =============================================================================

/// Sums `remaining` across every bucket of every supplied bridge. Used to
/// assert the contract's single pooled USDC balance always reconciles with
/// the total escrow it still owes.
fn total_remaining(client: &PurposeVaultContractClient<'_>, bridge_ids: &[u64]) -> i128 {
    let mut total: i128 = 0;
    for id in bridge_ids {
        let bridge = client.get_bridge(id);
        for i in 0..bridge.buckets.len() {
            total += bridge.buckets.get(i).unwrap().remaining;
        }
    }
    total
}

// ---- Finding: allowlist edits on a reclaimed (terminal) bucket -----------------

#[test]
fn set_allowlist_rejects_a_reclaimed_bucket() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let merchant = Address::generate(&env);

    mint(&env, &usdc, &sender, 5_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(
            &env,
            "Store",
            5_000,
            Rule::MerchantLocked,
            None,
            Some(now + 100),
        ),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    env.ledger().set_timestamp(now + 200);
    client.reclaim(&sender, &bridge_id, &0u32);

    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::set_allowlist(
            env.clone(),
            recipient,
            bridge_id,
            0,
            vec![&env, merchant],
        )
    });
    assert_eq!(result, Err(ContractError::BucketReclaimed));
}

// ---- Finding: reclaimed buckets are terminal for every spend path --------------

#[test]
fn a_reclaimed_bucket_cannot_be_spent_from_by_any_path() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 20_000);
    let now = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Free", 10_000, Rule::Free, None, Some(now + 100)),
        bucket_input_full(
            &env,
            "Approval",
            10_000,
            Rule::ApprovalRequired,
            None,
            Some(now + 100),
        ),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    // Create a pending request while the approval bucket is still live.
    let request_id = client.request_spend(
        &recipient,
        &bridge_id,
        &1u32,
        &destination,
        &5_000,
        &String::from_str(&env, "pre-reclaim"),
    );

    env.ledger().set_timestamp(now + 200);
    client.reclaim(&sender, &bridge_id, &0u32);
    client.reclaim(&sender, &bridge_id, &1u32);

    // Direct spend on the reclaimed Free bucket: rejected.
    let spend_result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(
            env.clone(),
            recipient.clone(),
            bridge_id,
            0,
            destination.clone(),
            1,
        )
    });
    assert_eq!(spend_result, Err(ContractError::BucketReclaimed));

    // Approving the pre-existing pending request against the reclaimed
    // approval bucket: also rejected. This is the important one — the
    // request predates the reclaim and was perfectly valid when created.
    let approve_result = env.as_contract(&contract_id, || {
        PurposeVaultContract::approve_spend(env.clone(), sender, bridge_id, request_id)
    });
    assert_eq!(approve_result, Err(ContractError::BucketReclaimed));

    // New requests against it: rejected too.
    let request_result = env.as_contract(&contract_id, || {
        PurposeVaultContract::request_spend(
            env.clone(),
            recipient,
            bridge_id,
            1,
            destination,
            1,
            String::from_str(&env, "post-reclaim"),
        )
    });
    assert_eq!(request_result, Err(ContractError::BucketReclaimed));
}

// ---- Cross-bridge / cross-bucket isolation -------------------------------------

#[test]
fn one_bridges_recipient_cannot_spend_another_bridges_bucket() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender_a = Address::generate(&env);
    let recipient_a = Address::generate(&env);
    let sender_b = Address::generate(&env);
    let recipient_b = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender_a, 10_000);
    mint(&env, &usdc, &sender_b, 10_000);
    let bridge_a = client.create_bridge(&sender_a, &recipient_a, &one_bucket(&env, 10_000));
    let bridge_b = client.create_bridge(&sender_b, &recipient_b, &one_bucket(&env, 10_000));

    // B's recipient targeting A's bridge.
    let spend_result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(
            env.clone(),
            recipient_b.clone(),
            bridge_a,
            0,
            destination.clone(),
            1_000,
        )
    });
    assert_eq!(spend_result, Err(ContractError::Unauthorized));

    // B's sender trying to reclaim A's bridge.
    let reclaim_result = env.as_contract(&contract_id, || {
        PurposeVaultContract::reclaim(env.clone(), sender_b, bridge_a, 0)
    });
    assert_eq!(reclaim_result, Err(ContractError::Unauthorized));

    // Neither bridge's accounting moved.
    assert_eq!(
        client
            .get_bridge(&bridge_a)
            .buckets
            .get(0)
            .unwrap()
            .remaining,
        10_000
    );
    assert_eq!(
        client
            .get_bridge(&bridge_b)
            .buckets
            .get(0)
            .unwrap()
            .remaining,
        10_000
    );
}

#[test]
fn a_request_id_cannot_be_approved_under_a_different_bridge() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender_a = Address::generate(&env);
    let recipient_a = Address::generate(&env);
    let sender_b = Address::generate(&env);
    let recipient_b = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender_a, 10_000);
    mint(&env, &usdc, &sender_b, 10_000);
    let approval_buckets = |env: &Env| {
        vec![
            env,
            bucket_input_full(env, "Rent", 10_000, Rule::ApprovalRequired, None, None),
        ]
    };
    let bridge_a = client.create_bridge(&sender_a, &recipient_a, &approval_buckets(&env));
    let bridge_b = client.create_bridge(&sender_b, &recipient_b, &approval_buckets(&env));

    let request_on_a = client.request_spend(
        &recipient_a,
        &bridge_a,
        &0u32,
        &destination,
        &5_000,
        &String::from_str(&env, "a"),
    );

    // B's sender tries to approve A's request id under B's bridge. The
    // request is keyed by (bridge_id, request_id), so under B it simply
    // does not exist.
    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::approve_spend(env.clone(), sender_b, bridge_b, request_on_a)
    });
    assert_eq!(result, Err(ContractError::RequestNotFound));

    // A's bucket is untouched.
    assert_eq!(
        client
            .get_bridge(&bridge_a)
            .buckets
            .get(0)
            .unwrap()
            .remaining,
        10_000
    );
}

// ---- Boundary conditions --------------------------------------------------------

#[test]
fn spend_of_exactly_the_remaining_balance_succeeds_and_zeroes_the_bucket() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 10_000);
    let bridge_id = client.create_bridge(&sender, &recipient, &one_bucket(&env, 10_000));

    client.spend(&recipient, &bridge_id, &0u32, &destination, &10_000);

    let bucket = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    assert_eq!(bucket.remaining, 0);
    assert_eq!(bucket.spent_total, 10_000);
    assert_eq!(
        bucket.allocated,
        bucket.remaining + bucket.spent_total + bucket.reclaimed_total
    );
    assert_eq!(token.balance(&contract_id), 0);

    // One more unit is now rejected.
    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(env.clone(), recipient, bridge_id, 0, destination, 1)
    });
    assert_eq!(result, Err(ContractError::InsufficientBalance));
}

#[test]
fn spend_of_exactly_the_daily_limit_succeeds_and_one_more_unit_fails() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 100_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Daily", 100_000, Rule::Free, Some(10_000), None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    // Exactly at the limit: allowed.
    client.spend(&recipient, &bridge_id, &0u32, &destination, &10_000);

    // One unit over: rejected.
    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(env.clone(), recipient, bridge_id, 0, destination, 1)
    });
    assert_eq!(result, Err(ContractError::ExceededSpendingLimit));
}

#[test]
fn daily_limit_resets_only_after_a_full_window_elapses() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 100_000);
    let start = env.ledger().timestamp();
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Daily", 100_000, Rule::Free, Some(10_000), None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    client.spend(&recipient, &bridge_id, &0u32, &destination, &10_000);

    // One second short of a full 24h window: still the same window, so
    // still blocked.
    env.ledger().set_timestamp(start + 86_400 - 1);
    let still_blocked = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(
            env.clone(),
            recipient.clone(),
            bridge_id,
            0,
            destination.clone(),
            1,
        )
    });
    assert_eq!(still_blocked, Err(ContractError::ExceededSpendingLimit));

    // Exactly one full window later: the allowance resets.
    env.ledger().set_timestamp(start + 86_400);
    client.spend(&recipient, &bridge_id, &0u32, &destination, &10_000);

    let bucket = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    assert_eq!(bucket.spent_total, 20_000);
    assert_eq!(bucket.remaining, 80_000);
    assert_eq!(
        bucket.allocated,
        bucket.remaining + bucket.spent_total + bucket.reclaimed_total
    );
}

#[test]
fn expiry_boundary_hands_off_cleanly_from_spending_to_reclaiming() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let start = env.ledger().timestamp();
    let expiry = start + 1_000;
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Trip", 10_000, Rule::Free, None, Some(expiry)),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    // One second before expiry: spend allowed, reclaim refused.
    env.ledger().set_timestamp(expiry - 1);
    let early_reclaim = env.as_contract(&contract_id, || {
        PurposeVaultContract::reclaim(env.clone(), sender.clone(), bridge_id, 0)
    });
    assert_eq!(early_reclaim, Err(ContractError::BucketNotYetExpired));
    client.spend(&recipient, &bridge_id, &0u32, &destination, &1_000);

    // Exactly at expiry: spend refused, reclaim allowed. The two
    // conditions are exact complements — there is no instant where both
    // are possible, and none where neither is.
    env.ledger().set_timestamp(expiry);
    let late_spend = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(env.clone(), recipient, bridge_id, 0, destination, 1_000)
    });
    assert_eq!(late_spend, Err(ContractError::BucketExpired));
    client.reclaim(&sender, &bridge_id, &0u32);

    let bucket = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    assert_eq!(bucket.spent_total, 1_000);
    assert_eq!(bucket.reclaimed_total, 9_000);
    assert_eq!(bucket.remaining, 0);
    assert_eq!(
        bucket.allocated,
        bucket.remaining + bucket.spent_total + bucket.reclaimed_total
    );
}

// ---- Counter overflow -------------------------------------------------------------

#[test]
fn bridge_id_overflow_is_reported_not_wrapped() {
    let env = Env::default();
    let (_client, contract_id, _usdc) = setup(&env);
    env.as_contract(&contract_id, || {
        env.storage()
            .persistent()
            .set(&DataKey::BridgeCounter, &u64::MAX);

        assert_eq!(
            storage::next_bridge_id(&env),
            Err(ContractError::ArithmeticOverflow)
        );

        let unchanged: u64 = env
            .storage()
            .persistent()
            .get(&DataKey::BridgeCounter)
            .unwrap();
        assert_eq!(unchanged, u64::MAX);
    });
}

// ---- Multiple simultaneous pending requests ----------------------------------------

#[test]
fn many_pending_requests_cannot_collectively_exceed_the_allocation() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let destination = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender, 10_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Rent", 10_000, Rule::ApprovalRequired, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    // Five pending requests of 4_000 each = 20_000 requested against a
    // 10_000 bucket. Each is individually valid at creation time.
    let mut request_ids: Vec<u64> = Vec::new(&env);
    for i in 0..5u32 {
        let id = client.request_spend(
            &recipient,
            &bridge_id,
            &0u32,
            &destination,
            &4_000,
            &String::from_str(&env, "r"),
        );
        assert_eq!(id, (i + 1) as u64);
        request_ids.push_back(id);
    }

    // Only two can ever execute (8_000); the third must fail and every
    // one after it too.
    client.approve_spend(&sender, &bridge_id, &request_ids.get(0).unwrap());
    client.approve_spend(&sender, &bridge_id, &request_ids.get(1).unwrap());

    for i in 2..5u32 {
        let id = request_ids.get(i).unwrap();
        let result = env.as_contract(&contract_id, || {
            PurposeVaultContract::approve_spend(env.clone(), sender.clone(), bridge_id, id)
        });
        assert_eq!(result, Err(ContractError::InsufficientBalance));
    }

    let bucket = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    assert_eq!(bucket.spent_total, 8_000);
    assert_eq!(bucket.remaining, 2_000);
    assert_eq!(
        bucket.allocated,
        bucket.remaining + bucket.spent_total + bucket.reclaimed_total
    );
    // Never paid out more than it held.
    assert_eq!(token.balance(&destination), 8_000);
    assert_eq!(token.balance(&contract_id), 2_000);
}

// ---- Allowlist replacement semantics -------------------------------------------------

#[test]
fn set_allowlist_replacement_revokes_the_previous_merchants() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let old_merchant = Address::generate(&env);
    let new_merchant = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Store", 10_000, Rule::MerchantLocked, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    client.set_allowlist(
        &recipient,
        &bridge_id,
        &0u32,
        &vec![&env, old_merchant.clone()],
    );
    client.spend(&recipient, &bridge_id, &0u32, &old_merchant, &1_000);

    // Replace the list wholesale. The old merchant must lose access.
    client.set_allowlist(
        &recipient,
        &bridge_id,
        &0u32,
        &vec![&env, new_merchant.clone()],
    );

    let revoked = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(
            env.clone(),
            recipient.clone(),
            bridge_id,
            0,
            old_merchant,
            1_000,
        )
    });
    assert_eq!(revoked, Err(ContractError::InvalidMerchant));

    // And the new merchant works.
    client.spend(&recipient, &bridge_id, &0u32, &new_merchant, &1_000);

    let bucket = client.get_bridge(&bridge_id).buckets.get(0).unwrap();
    assert_eq!(bucket.merchant_allowlist.len(), 1);
    assert_eq!(bucket.spent_total, 2_000);
}

#[test]
fn set_allowlist_accepts_an_empty_list_and_that_blocks_all_spending() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);
    let merchant = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Store", 10_000, Rule::MerchantLocked, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    client.set_allowlist(&recipient, &bridge_id, &0u32, &vec![&env, merchant.clone()]);
    client.set_allowlist(&recipient, &bridge_id, &0u32, &Vec::new(&env));

    assert_eq!(
        client
            .get_bridge(&bridge_id)
            .buckets
            .get(0)
            .unwrap()
            .merchant_allowlist
            .len(),
        0
    );

    // An empty allowlist fails closed — nothing is spendable.
    let result = env.as_contract(&contract_id, || {
        PurposeVaultContract::spend(env.clone(), recipient, bridge_id, 0, merchant, 1_000)
    });
    assert_eq!(result, Err(ContractError::InvalidMerchant));
}

#[test]
fn set_allowlist_accepts_exactly_the_maximum_size() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _contract_id, usdc) = setup(&env);
    let sender = Address::generate(&env);
    let recipient = Address::generate(&env);

    mint(&env, &usdc, &sender, 10_000);
    let buckets = vec![
        &env,
        bucket_input_full(&env, "Store", 10_000, Rule::MerchantLocked, None, None),
    ];
    let bridge_id = client.create_bridge(&sender, &recipient, &buckets);

    // Exactly MAX_ALLOWLIST_SIZE (20) is allowed; 21 is covered by
    // `set_allowlist_enforces_max_size`.
    let mut exactly_max: Vec<Address> = Vec::new(&env);
    for _ in 0..20 {
        exactly_max.push_back(Address::generate(&env));
    }
    client.set_allowlist(&recipient, &bridge_id, &0u32, &exactly_max);

    assert_eq!(
        client
            .get_bridge(&bridge_id)
            .buckets
            .get(0)
            .unwrap()
            .merchant_allowlist
            .len(),
        20
    );
}

// ---- Aggregate solvency across a long mixed sequence -----------------------------------

#[test]
fn contract_balance_reconciles_with_aggregate_escrow_across_many_operations() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, contract_id, usdc) = setup(&env);
    let sender_a = Address::generate(&env);
    let recipient_a = Address::generate(&env);
    let sender_b = Address::generate(&env);
    let recipient_b = Address::generate(&env);
    let merchant = Address::generate(&env);
    let destination = Address::generate(&env);
    let token = TokenClient::new(&env, &usdc);

    mint(&env, &usdc, &sender_a, 60_000);
    mint(&env, &usdc, &sender_b, 30_000);

    let start = env.ledger().timestamp();

    // Bridge A: three buckets, one of each rule, one with an expiry.
    let buckets_a = vec![
        &env,
        bucket_input_full(&env, "Free", 20_000, Rule::Free, None, None),
        bucket_input_full(&env, "Store", 20_000, Rule::MerchantLocked, None, None),
        bucket_input_full(
            &env,
            "Rent",
            20_000,
            Rule::ApprovalRequired,
            None,
            Some(start + 5_000),
        ),
    ];
    let bridge_a = client.create_bridge(&sender_a, &recipient_a, &buckets_a);

    // Bridge B: a single expiring Free bucket.
    let buckets_b = vec![
        &env,
        bucket_input_full(&env, "Trip", 30_000, Rule::Free, None, Some(start + 1_000)),
    ];
    let bridge_b = client.create_bridge(&sender_b, &recipient_b, &buckets_b);

    let ids = [bridge_a, bridge_b];
    assert_eq!(token.balance(&contract_id), 90_000);
    assert_eq!(total_remaining(&client, &ids), 90_000);

    // Mixed operations.
    client.spend(&recipient_a, &bridge_a, &0u32, &destination, &7_500);
    client.set_allowlist(
        &recipient_a,
        &bridge_a,
        &1u32,
        &vec![&env, merchant.clone()],
    );
    client.spend(&recipient_a, &bridge_a, &1u32, &merchant, &3_000);
    let req = client.request_spend(
        &recipient_a,
        &bridge_a,
        &2u32,
        &destination,
        &6_000,
        &String::from_str(&env, "rent"),
    );
    client.approve_spend(&sender_a, &bridge_a, &req);
    client.spend(&recipient_b, &bridge_b, &0u32, &destination, &10_000);

    assert_eq!(
        token.balance(&contract_id),
        total_remaining(&client, &ids),
        "pooled custody must equal aggregate remaining escrow after spends"
    );

    // Expire and reclaim both expiring buckets.
    env.ledger().set_timestamp(start + 6_000);
    client.reclaim(&sender_b, &bridge_b, &0u32);
    client.reclaim(&sender_a, &bridge_a, &2u32);

    assert_eq!(
        token.balance(&contract_id),
        total_remaining(&client, &ids),
        "pooled custody must still equal aggregate remaining escrow after reclaims"
    );

    // Per-bucket invariant holds everywhere, and nothing leaked.
    let mut allocated_sum: i128 = 0;
    let mut outflow_sum: i128 = 0;
    for id in ids.iter() {
        let bridge = client.get_bridge(id);
        for i in 0..bridge.buckets.len() {
            let b = bridge.buckets.get(i).unwrap();
            assert_eq!(
                b.allocated,
                b.remaining + b.spent_total + b.reclaimed_total,
                "accounting invariant violated on bucket {}",
                i
            );
            allocated_sum += b.allocated;
            outflow_sum += b.spent_total + b.reclaimed_total;
        }
    }
    assert_eq!(allocated_sum, 90_000);
    assert_eq!(
        token.balance(&contract_id),
        allocated_sum - outflow_sum,
        "every unit that left custody is accounted for as spent or reclaimed"
    );
}
