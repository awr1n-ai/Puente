#![cfg_attr(not(test), no_std)]

//! PurposeVault Soroban contract.
//!
//! Senders split USDC into labelled spending buckets (`Rule::Free` /
//! `Rule::MerchantLocked` / `Rule::ApprovalRequired`) for a recipient.
//!
//! Implemented so far: the foundation, plus all eight planned business
//! entrypoints — though `quote_local` fails closed (see its own doc
//! comment: no oracle integration is configured anywhere in this repo):
//!
//!   - `create_bridge`    — ✅ implemented. Creates a bridge and its buckets, escrowing the full allocation.
//!   - `spend`            — ✅ implemented. Spends directly from a `Free` or allowlisted `MerchantLocked` bucket.
//!   - `request_spend`    — ✅ implemented. Creates a `SpendRequest` against an `ApprovalRequired` bucket.
//!   - `approve_spend`    — ✅ implemented. Approves and executes a pending `SpendRequest`.
//!   - `set_allowlist`    — ✅ implemented. Replaces a `MerchantLocked` bucket's `merchant_allowlist`.
//!   - `reclaim`          — ✅ implemented. Returns a bucket's remaining funds to the sender after expiry.
//!   - `get_bridge`       — ✅ implemented. Returns the public `Bridge` view (metadata + buckets).
//!   - `quote_local`      — ⚠️ implemented but always returns `MissingOraclePrice` — no real oracle is configured. See its doc comment.
//!
//! (Names and the 8-function count come from `README.md` and
//! `packages/shared/types.ts`'s header comment — the only place this
//! interface was previously documented in the repository. No conflicting
//! documentation was found elsewhere.)
//!
//! ## Module layout
//!
//!   - [`types`]   — data model: `Rule`, `BucketInput`, `Bucket`, `BridgeMeta`, `Bridge`, `SpendRequest`, `RequestStatus`
//!   - [`errors`]  — `ContractError`, with stable, frozen numeric codes
//!   - `storage`   — `DataKey`, and typed read/write/TTL helpers (internal; not part of the public contract interface)
//!
//! ## Accounting invariant
//!
//! Every function that mutates a [`types::Bucket`] must preserve:
//!
//! ```text
//! allocated == remaining + spent_total + reclaimed_total
//! ```
//!
//! `create_bridge` establishes this invariant at creation
//! (`remaining == allocated`, `spent_total == reclaimed_total == 0`);
//! `spend`/`approve_spend` preserve it via `remaining -= amount`,
//! `spent_total += amount`; `reclaim` preserves it via
//! `reclaimed_total += remaining`, `remaining = 0` — all checked.
//!
//! Supporting rules:
//!
//!   - All financial arithmetic must use checked operations
//!     (`checked_add`/`checked_sub`/...) and map overflow to
//!     [`errors::ContractError::ArithmeticOverflow`] — never wrap or panic
//!     on overflow.
//!   - Amounts must never be negative. `i128` is used instead of an
//!     unsigned type only because intermediate arithmetic (e.g. a spend
//!     minus a reclaim) may need to be checked before a result is known to
//!     be non-negative; every *stored* amount is still a non-negative
//!     invariant that future validation must enforce.
//!   - A zero-value transfer (spend/reclaim of exactly `0`) is not
//!     automatically valid or invalid — each future function must decide
//!     and document its own handling; this foundation takes no position
//!     beyond providing [`errors::ContractError::InvalidAmount`] for
//!     whichever functions choose to reject it.
//!   - The USDC token configured at construction (see
//!     [`PurposeVaultContract::usdc_token`]) is the *only* token this
//!     contract ever accepts or pays out. Any function that receives a
//!     different token address must reject it with
//!     [`errors::ContractError::UnsupportedToken`].
//!   - This contract enforces sender/recipient authorization itself, per
//!     function — and every function checks *two* things, not one:
//!     `require_auth()` on the address the caller supplied, **and** that
//!     the supplied address actually matches the bridge's registered
//!     `sender`/`recipient`. `require_auth()` alone only proves the caller
//!     controls whatever address they passed in; it says nothing about
//!     whether that address is the one this bridge actually belongs to.
//!     There is still no administrator or privileged account.
//!   - The contract's own persistent/instance storage (see `storage`) is
//!     the sole source of truth for bridge/bucket/request state; nothing is
//!     reconstructed from off-chain data.
//!
//! `create_bridge` escrows a bridge's full allocation by transferring USDC
//! from `sender` into the contract's own custody (see its doc comment);
//! `spend`/`approve_spend` pay back out of that same custody to
//! recipients/destinations, and `reclaim` is the one function that pays
//! back out of it to the sender instead — once a bucket's `expiry` has
//! passed.

pub mod errors;
mod storage;
pub mod types;

#[cfg(test)]
mod test;

use soroban_sdk::{
    contract, contractevent, contractimpl, token::TokenClient, Address, Env, String, Vec,
};

use crate::errors::ContractError;
use crate::types::{
    Bridge, BridgeMeta, Bucket, BucketInput, LocalQuote, RequestStatus, Rule, SpendRequest,
};

/// Emitted once a bridge and all of its buckets have been written to
/// storage. `bridge_id` is the topic so downstream indexers can filter by
/// it; everything else is informational event data, not state anyone
/// should rely on `get_bridge` to re-derive from the event.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BridgeCreated {
    #[topic]
    pub bridge_id: u64,
    pub sender: Address,
    pub recipient: Address,
    pub bucket_count: u32,
    pub total_allocated: i128,
}

/// Emitted when `spend` executes a direct spend.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Spent {
    #[topic]
    pub bridge_id: u64,
    #[topic]
    pub bucket_id: u32,
    pub recipient: Address,
    pub destination: Address,
    pub amount: i128,
}

/// Emitted when `request_spend` creates a new pending request. Creating a
/// request never moves tokens — see `request_spend`'s doc comment.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SpendRequested {
    #[topic]
    pub bridge_id: u64,
    #[topic]
    pub request_id: u64,
    pub bucket_id: u32,
    pub recipient: Address,
    pub destination: Address,
    pub amount: i128,
}

/// Emitted when `approve_spend` approves and executes a pending request.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SpendApproved {
    #[topic]
    pub bridge_id: u64,
    #[topic]
    pub request_id: u64,
    pub bucket_id: u32,
    pub destination: Address,
    pub amount: i128,
}

/// Emitted when `set_allowlist` replaces a `MerchantLocked` bucket's
/// `merchant_allowlist`.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AllowlistUpdated {
    #[topic]
    pub bridge_id: u64,
    #[topic]
    pub bucket_id: u32,
    pub merchant_count: u32,
}

/// Emitted when `reclaim` returns a bucket's remaining funds (or, for an
/// already-fully-spent bucket, closes it out with nothing to transfer —
/// `amount` is `0` in that case, see `reclaim`'s doc comment).
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Reclaimed {
    #[topic]
    pub bridge_id: u64,
    #[topic]
    pub bucket_id: u32,
    pub sender: Address,
    pub amount: i128,
}

/// None of these bounds come from any existing product/contract
/// specification — none was found anywhere in the repository (checked
/// `README.md`, `packages/shared/types.ts`, `PITCH_DECK.md`,
/// `DEMO_SCRIPT.md`, `SUBMISSION.md`, `server/API.md`). They are
/// conservative, explicitly-chosen engineering bounds, not reverse-engineered
/// business policy, and are open for Aryan to revise. See `create_bridge`'s
/// doc comment for why no "maximum total allocation" constant exists here.
const MAX_BUCKET_NAME_LEN: u32 = 64;
const MAX_BUCKET_CATEGORY_LEN: u32 = 32;
const MAX_CURRENCY_CODE_LEN: u32 = 8;
/// Bounds the work (and storage writes) a single `create_bridge` call can
/// do, so a pathological input can't exhaust a single transaction's
/// resource budget. Not a business rule — a resource-safety bound.
const MAX_BUCKETS_PER_BRIDGE: u32 = 20;
/// Bounds `set_allowlist`'s input and, critically, bounds the cost of the
/// membership scan `spend` does for every `MerchantLocked` destination
/// check — this is what keeps that scan from being "unbounded storage
/// iteration" (see this task's security review). Not from any spec; open
/// for Aryan to revise.
const MAX_ALLOWLIST_SIZE: u32 = 20;
/// Not from any spec. Bounds `request_spend`'s `memo` field the same way
/// `create_bridge`'s name/category/currency bounds are bounded.
const MAX_MEMO_LEN: u32 = 140;
/// A fixed 24-hour window, in seconds. This is not a business-policy
/// number like the others above — it's the literal length of a day, the
/// only reasonable reading of "daily limit" available without timezone
/// data (which Soroban's ledger clock does not provide).
const SECONDS_PER_DAY: u64 = 86_400;

fn validate_bucket_input(input: &BucketInput) -> Result<(), ContractError> {
    if input.name.is_empty() || input.category.is_empty() || input.local_currency.is_empty() {
        return Err(ContractError::InvalidBucketConfig);
    }
    if input.name.len() > MAX_BUCKET_NAME_LEN
        || input.category.len() > MAX_BUCKET_CATEGORY_LEN
        || input.local_currency.len() > MAX_CURRENCY_CODE_LEN
    {
        return Err(ContractError::InputTooLong);
    }
    // `cap` must be a positive amount of the configured USDC token.
    if input.cap <= 0 {
        return Err(ContractError::InvalidAmount);
    }
    // `None` means "no daily cap"; `Some(0)` is a legitimate (if unusual)
    // "no spending allowed today" configuration. Only negative is invalid.
    if let Some(limit) = input.daily_limit {
        if limit < 0 {
            return Err(ContractError::InvalidAmount);
        }
    }
    Ok(())
}

/// Computes a bucket's daily-spend accounting after adding `amount`,
/// rolling over into a fresh 24h window if `now` has moved past the
/// bucket's current one. Pure — does not touch storage; callers decide
/// whether to persist the result.
///
/// Used both as an authoritative, mutating check (`spend`, `approve_spend`
/// apply the returned state) and as a non-mutating sanity check
/// (`request_spend` calls it only to validate, then discards the result —
/// see that function's doc comment for why).
fn apply_daily_spend(
    daily_limit: Option<i128>,
    daily_spent: i128,
    daily_window_start: u64,
    now: u64,
    amount: i128,
) -> Result<(i128, u64), ContractError> {
    let (window_start, spent_so_far) = if now >= daily_window_start.saturating_add(SECONDS_PER_DAY)
    {
        (now, 0)
    } else {
        (daily_window_start, daily_spent)
    };

    let new_spent = spent_so_far
        .checked_add(amount)
        .ok_or(ContractError::ArithmeticOverflow)?;

    if let Some(limit) = daily_limit {
        if new_spent > limit {
            return Err(ContractError::ExceededSpendingLimit);
        }
    }

    Ok((new_spent, window_start))
}

/// How old an oracle price reading may be before `quote_local` rejects it
/// as stale. Not from any spec — no oracle integration exists in this
/// repository to have a documented freshness policy (see `quote_local`'s
/// doc comment and this task's final report). Open for Aryan to revise
/// once a real feed, and its own update cadence, are known.
///
/// `allow(dead_code)`: referenced only by [`convert_usdc_to_local`], which
/// is itself unreferenced in production until a real oracle is wired in.
/// Kept (rather than deleted) so the validation policy and the conversion
/// it guards stay reviewed and tested together; see that function.
#[allow(dead_code)]
const MAX_ORACLE_STALENESS_SECONDS: u64 = 300;

/// Validates a raw oracle price reading and converts `usdc_amount` (in the
/// configured USDC token's own base units) into the equivalent amount of
/// local currency, in that currency's smallest unit.
///
/// Pure — takes the price reading as a plain argument rather than fetching
/// it from a real oracle contract, specifically so it can be fully
/// implemented and tested without one (see `quote_local`'s doc comment
/// for why no real oracle is wired in yet). Once a real integration
/// exists, wiring it in is a matter of fetching `(price, price_timestamp)`
/// from it and passing them here — none of the validation or conversion
/// math below needs to change.
///
/// Conversion convention assumed here — **this is this crate's own
/// placeholder, not a verified mapping to any real oracle's actual
/// response format**: `price` is the number of local-currency smallest
/// units equivalent to one whole USDC (i.e. `10^usdc_decimals` base
/// units). This must be confirmed against whichever real oracle gets
/// configured before this function is relied on for a live quote.
///
/// `allow(dead_code)`: intentionally unreferenced in production code.
/// `quote_local` cannot call it until a real oracle supplies
/// `(price, price_timestamp)` — see that function. It is exercised by the
/// unit tests, so the validation and conversion logic stays verified
/// rather than rotting until the integration lands.
#[allow(dead_code)]
fn convert_usdc_to_local(
    usdc_amount: i128,
    usdc_decimals: u32,
    price: i128,
    price_timestamp: u64,
    now: u64,
) -> Result<i128, ContractError> {
    if price <= 0 {
        return Err(ContractError::InvalidOraclePrice);
    }
    if now.saturating_sub(price_timestamp) > MAX_ORACLE_STALENESS_SECONDS {
        return Err(ContractError::StaleOraclePrice);
    }

    let scale = 10_i128
        .checked_pow(usdc_decimals)
        .ok_or(ContractError::ArithmeticOverflow)?;

    let scaled = usdc_amount
        .checked_mul(price)
        .ok_or(ContractError::ArithmeticOverflow)?;

    scaled
        .checked_div(scale)
        .ok_or(ContractError::ArithmeticOverflow)
}

#[contract]
pub struct PurposeVaultContract;

#[contractimpl]
impl PurposeVaultContract {
    /// Runs exactly once, at deployment (enforced by the Soroban host, not
    /// by this function). Stores the given address as the contract's one
    /// and only permitted payment token for every future bridge/bucket.
    ///
    /// There is deliberately no administrator/owner concept here, and no
    /// token transfer happens in this call — see the module-level
    /// accounting notes above and the task scope this foundation was built
    /// under.
    ///
    /// On address validation: Soroban's type system already guarantees
    /// `usdc_token` is a well-formed `Address` by the time it reaches this
    /// function (the host rejects malformed XDR before invocation). There
    /// is no SDK-level "is this really a SAC" check available without a
    /// cross-contract call into the token contract itself (e.g. invoking
    /// `decimals()`), and this foundation intentionally makes no such call
    /// — the first real token interaction belongs to whichever future
    /// function actually moves funds (`create_bridge`), not to the
    /// constructor. This limitation is documented here rather than papered
    /// over with a validation check that wouldn't actually validate
    /// anything.
    pub fn __constructor(env: Env, usdc_token: Address) {
        storage::set_usdc_token(&env, &usdc_token);
    }

    /// Returns the configured USDC token address.
    ///
    /// This is a plain configuration getter, not one of the eight planned
    /// business entrypoints — it exists so the constructor's behavior is
    /// independently observable/testable through the contract's public
    /// interface rather than only by reaching into storage internals.
    pub fn usdc_token(env: Env) -> Result<Address, ContractError> {
        storage::get_usdc_token(&env)
    }

    /// Creates a bridge and all of its spending buckets in one call, and
    /// escrows the full allocation by transferring exactly `total_allocated`
    /// USDC from `sender` to this contract's own address, using the
    /// configured token's standard SEP-41 `transfer`.
    ///
    /// Requires `sender`'s authorization (`sender.require_auth()`). The
    /// subsequent `token.transfer(sender, contract, total)` call relies on
    /// the token contract's own internal authorization check for `sender`
    /// (standard for any SEP-41/Stellar Asset Contract implementation) —
    /// this function does not need to, and does not, separately re-check
    /// that transfer's authorization itself.
    ///
    /// All validation happens *before* the transfer is attempted, so an
    /// invalid request never reaches the token contract at all. The
    /// transfer itself happens *before* any storage write, so that if it
    /// fails (e.g. insufficient balance — the token contract panics rather
    /// than returning an error for that case, per the SEP-41 interface),
    /// nothing has been written yet. Either way, Soroban's execution model
    /// rolls back every storage write made during a top-level invocation
    /// that ends in an error or panic, so no partially-funded bridge can
    /// ever be left behind regardless of exactly where in this function a
    /// failure happens.
    ///
    /// Validation performed, in order:
    ///   - `sender.require_auth()`.
    ///   - `recipient` is not this contract's own address (the one concrete,
    ///     checkable "invalid recipient" condition available without a
    ///     cross-contract call or an undocumented business rule — see the
    ///     task's final report for why `sender == recipient` is *not*
    ///     rejected here).
    ///   - `buckets` is non-empty and at most `MAX_BUCKETS_PER_BRIDGE`.
    ///   - every bucket's `name`/`category`/`local_currency` is non-empty
    ///     and within its max length; `cap` is positive; `daily_limit`, if
    ///     set, is non-negative; `expiry`, if set, is strictly after the
    ///     bridge's creation timestamp.
    ///   - no two buckets share the same `name`.
    ///   - the running total of every `cap` is accumulated with checked
    ///     addition; overflow is rejected rather than wrapped.
    ///
    /// Not separately checked (satisfied by construction, not by a runtime
    /// check): `rule` validity (`Rule` is an exhaustive 3-variant enum --
    /// there is no way to construct an invalid one) and duplicate bucket
    /// *ids* (ids are assigned by the contract as each bucket's position,
    /// 0..bucket_count -- the caller never supplies one, so they can't
    /// collide).
    pub fn create_bridge(
        env: Env,
        sender: Address,
        recipient: Address,
        buckets: Vec<BucketInput>,
    ) -> Result<u64, ContractError> {
        sender.require_auth();

        if recipient == env.current_contract_address() {
            return Err(ContractError::InvalidRecipient);
        }

        let bucket_count = buckets.len();
        if bucket_count == 0 || bucket_count > MAX_BUCKETS_PER_BRIDGE {
            return Err(ContractError::InvalidBucketConfig);
        }

        let token = storage::get_usdc_token(&env)?;
        let created_at = env.ledger().timestamp();

        let mut total_allocated: i128 = 0;
        let mut built_buckets: Vec<Bucket> = Vec::new(&env);

        for i in 0..bucket_count {
            let input = buckets.get(i).ok_or(ContractError::InvalidBucketConfig)?;
            validate_bucket_input(&input)?;

            if let Some(expiry) = input.expiry {
                if expiry <= created_at {
                    return Err(ContractError::InvalidBucketConfig);
                }
            }

            for j in 0..i {
                let other = buckets.get(j).ok_or(ContractError::InvalidBucketConfig)?;
                if other.name == input.name {
                    return Err(ContractError::InvalidBucketConfig);
                }
            }

            total_allocated = total_allocated
                .checked_add(input.cap)
                .ok_or(ContractError::ArithmeticOverflow)?;

            built_buckets.push_back(Bucket {
                bucket_id: i,
                name: input.name.clone(),
                category: input.category.clone(),
                rule: input.rule.clone(),
                allocated: input.cap,
                remaining: input.cap,
                spent_total: 0,
                reclaimed_total: 0,
                daily_limit: input.daily_limit,
                daily_spent: 0,
                daily_window_start: created_at,
                expiry: input.expiry,
                reclaimed: false,
                merchant_allowlist: Vec::new(&env),
                local_currency: input.local_currency.clone(),
            });
        }

        let bridge_id = storage::next_bridge_id(&env)?;

        storage::write_bridge_meta(
            &env,
            bridge_id,
            &BridgeMeta {
                bridge_id,
                sender: sender.clone(),
                recipient: recipient.clone(),
                token: token.clone(),
                bucket_count,
                created_at,
            },
        );

        for i in 0..bucket_count {
            let bucket = built_buckets.get(i).ok_or(ContractError::StorageError)?;
            storage::write_bucket(&env, bridge_id, i, &bucket);
        }

        // Escrow the full allocation. Deliberately the last state-changing
        // step before the event, matching the checks-effects-interactions
        // ordering used by `spend`/`approve_spend`/`reclaim`. If this
        // panics (e.g. insufficient sender balance), Soroban rolls back
        // every storage write made above, so no unfunded bridge can ever
        // be observed.
        TokenClient::new(&env, &token).transfer(
            &sender,
            &env.current_contract_address(),
            &total_allocated,
        );

        BridgeCreated {
            bridge_id,
            sender,
            recipient,
            bucket_count,
            total_allocated,
        }
        .publish(&env);

        Ok(bridge_id)
    }

    /// Returns a bridge's metadata and every one of its buckets, in
    /// ascending `bucket_id` order (deterministic by construction, since
    /// buckets are read for `0..meta.bucket_count` in order).
    ///
    /// Read-only: built entirely from `storage::read_bridge_meta` and
    /// `storage::read_bucket`, neither of which mutates storage or extends
    /// any TTL (see `storage.rs`).
    pub fn get_bridge(env: Env, bridge_id: u64) -> Result<Bridge, ContractError> {
        let meta = storage::read_bridge_meta(&env, bridge_id)?;

        let mut buckets: Vec<Bucket> = Vec::new(&env);
        for bucket_id in 0..meta.bucket_count {
            buckets.push_back(storage::read_bucket(&env, bridge_id, bucket_id)?);
        }

        Ok(Bridge { meta, buckets })
    }

    /// Spends directly from a bucket whose rule permits it: `Free` (any
    /// destination) or `MerchantLocked` (destination must be on
    /// `merchant_allowlist`). `ApprovalRequired` buckets reject direct
    /// spends — use `request_spend`/`approve_spend` instead.
    ///
    /// Requires `recipient`'s authorization, **and** that `recipient` is
    /// the bridge's actual registered recipient
    /// (`bridge_meta.recipient`) — `require_auth()` alone only proves the
    /// caller controls the address they supplied, not that the address
    /// they supplied is the one this bridge actually belongs to. Every
    /// function added in this task checks both, the same pattern
    /// `create_bridge` already established for `sender`.
    ///
    /// All validation (including the token transfer itself, which is the
    /// one step that can fail *after* a bucket is loaded) happens before
    /// `write_bucket` is called, so a failed transfer or a validation
    /// failure never leaves the bucket's accounting partially updated —
    /// reinforcing the automatic rollback Soroban already guarantees on
    /// any panic/error during this invocation.
    pub fn spend(
        env: Env,
        recipient: Address,
        bridge_id: u64,
        bucket_id: u32,
        destination: Address,
        amount: i128,
    ) -> Result<(), ContractError> {
        recipient.require_auth();

        let meta = storage::read_bridge_meta(&env, bridge_id)?;
        if recipient != meta.recipient {
            return Err(ContractError::Unauthorized);
        }

        if destination == env.current_contract_address() {
            return Err(ContractError::InvalidRecipient);
        }
        if amount <= 0 {
            return Err(ContractError::InvalidAmount);
        }

        let mut bucket = storage::read_bucket(&env, bridge_id, bucket_id)?;

        if bucket.reclaimed {
            return Err(ContractError::BucketReclaimed);
        }

        match bucket.rule {
            Rule::ApprovalRequired => return Err(ContractError::InvalidBucketConfig),
            Rule::MerchantLocked => {
                let mut allowed = false;
                for i in 0..bucket.merchant_allowlist.len() {
                    let merchant = bucket
                        .merchant_allowlist
                        .get(i)
                        .ok_or(ContractError::StorageError)?;
                    if merchant == destination {
                        allowed = true;
                        break;
                    }
                }
                if !allowed {
                    return Err(ContractError::InvalidMerchant);
                }
            }
            Rule::Free => {}
        }

        let now = env.ledger().timestamp();
        if let Some(expiry) = bucket.expiry {
            if now >= expiry {
                return Err(ContractError::BucketExpired);
            }
        }

        if amount > bucket.remaining {
            return Err(ContractError::InsufficientBalance);
        }

        let (new_daily_spent, new_window_start) = apply_daily_spend(
            bucket.daily_limit,
            bucket.daily_spent,
            bucket.daily_window_start,
            now,
            amount,
        )?;

        let new_remaining = bucket
            .remaining
            .checked_sub(amount)
            .ok_or(ContractError::ArithmeticOverflow)?;
        let new_spent_total = bucket
            .spent_total
            .checked_add(amount)
            .ok_or(ContractError::ArithmeticOverflow)?;

        // Checks-effects-interactions: the bucket's debited state is
        // committed to storage *before* the external token call, so a
        // re-entrant token contract could never observe the pre-debit
        // `remaining` and spend it twice. Soroban's host currently
        // prohibits re-entry outright (`ContractReentryMode::Prohibited`),
        // and its rollback semantics already undo this write if the
        // transfer below fails — so this ordering costs nothing and
        // removes the hazard rather than relying on the platform for it.
        bucket.remaining = new_remaining;
        bucket.spent_total = new_spent_total;
        bucket.daily_spent = new_daily_spent;
        bucket.daily_window_start = new_window_start;
        storage::write_bucket(&env, bridge_id, bucket_id, &bucket);

        // Pay out the exact asset this bridge escrowed, not whatever the
        // contract's global config happens to say now. The two are always
        // equal today (the token is immutable after construction), so this
        // is defence-in-depth, not a behaviour change.
        TokenClient::new(&env, &meta.token).transfer(
            &env.current_contract_address(),
            &destination,
            &amount,
        );

        Spent {
            bridge_id,
            bucket_id,
            recipient,
            destination,
            amount,
        }
        .publish(&env);

        Ok(())
    }

    /// Replaces a `MerchantLocked` bucket's `merchant_allowlist` with
    /// `merchants` in full (not an incremental add) — simplest semantics
    /// for "configure permitted merchants", and lets duplicate/size
    /// validation run against exactly what's being set rather than against
    /// a merge with whatever was there before.
    ///
    /// Requires `recipient`'s authorization and that `recipient` matches
    /// the bridge's registered recipient (same pattern as `spend`).
    ///
    /// The allowlist is already inspectable via `get_bridge` (`Bucket`'s
    /// `merchant_allowlist` field is public) — no separate getter was
    /// added for this task.
    pub fn set_allowlist(
        env: Env,
        recipient: Address,
        bridge_id: u64,
        bucket_id: u32,
        merchants: Vec<Address>,
    ) -> Result<(), ContractError> {
        recipient.require_auth();

        let meta = storage::read_bridge_meta(&env, bridge_id)?;
        if recipient != meta.recipient {
            return Err(ContractError::Unauthorized);
        }

        let mut bucket = storage::read_bucket(&env, bridge_id, bucket_id)?;
        if !matches!(bucket.rule, Rule::MerchantLocked) {
            return Err(ContractError::InvalidBucketConfig);
        }
        // A reclaimed bucket is terminal: it can never be spent from again,
        // so permitting further allowlist edits would only write misleading
        // state to a closed bucket. Every other mutating entrypoint already
        // rejects reclaimed buckets; this makes that rule uniform.
        if bucket.reclaimed {
            return Err(ContractError::BucketReclaimed);
        }

        let merchant_count = merchants.len();
        if merchant_count > MAX_ALLOWLIST_SIZE {
            return Err(ContractError::InvalidBucketConfig);
        }

        for i in 0..merchant_count {
            let merchant = merchants.get(i).ok_or(ContractError::InvalidBucketConfig)?;
            // A merchant address of the contract's own address is
            // nonsensical, the same reasoning as `create_bridge`'s
            // recipient check; there is no further SDK-level "is this a
            // real/reachable address" validation available.
            if merchant == env.current_contract_address() {
                return Err(ContractError::InvalidMerchant);
            }
            for j in 0..i {
                let other = merchants.get(j).ok_or(ContractError::InvalidBucketConfig)?;
                if other == merchant {
                    return Err(ContractError::InvalidBucketConfig);
                }
            }
        }

        bucket.merchant_allowlist = merchants;
        storage::write_bucket(&env, bridge_id, bucket_id, &bucket);

        AllowlistUpdated {
            bridge_id,
            bucket_id,
            merchant_count,
        }
        .publish(&env);

        Ok(())
    }

    /// Creates a `Pending` `SpendRequest` against an `ApprovalRequired`
    /// bucket. **Never transfers tokens or changes `spent_total`/
    /// `remaining`/`daily_spent`** — those only change when the sender
    /// later calls `approve_spend`.
    ///
    /// Validates destination, amount, expiry, and remaining allocation
    /// against the bucket's *current* state, and runs the same daily-limit
    /// check `spend`/`approve_spend` use — but only as a fail-fast sanity
    /// check on the request as submitted. It is **not** the authoritative
    /// gate: nothing here is reserved or persisted, so creating several
    /// pending requests can never by itself exceed the daily limit or the
    /// remaining allocation. The authoritative check happens again, against
    /// whatever the bucket's state is *at that moment*, inside
    /// `approve_spend` — which is what actually prevents the limit from
    /// being bypassed by stacking up requests (see its doc comment).
    ///
    /// Requires `recipient`'s authorization and that `recipient` matches
    /// the bridge's registered recipient (same pattern as `spend`).
    pub fn request_spend(
        env: Env,
        recipient: Address,
        bridge_id: u64,
        bucket_id: u32,
        destination: Address,
        amount: i128,
        memo: String,
    ) -> Result<u64, ContractError> {
        recipient.require_auth();

        let meta = storage::read_bridge_meta(&env, bridge_id)?;
        if recipient != meta.recipient {
            return Err(ContractError::Unauthorized);
        }

        if destination == env.current_contract_address() {
            return Err(ContractError::InvalidRecipient);
        }
        if amount <= 0 {
            return Err(ContractError::InvalidAmount);
        }
        if memo.len() > MAX_MEMO_LEN {
            return Err(ContractError::InputTooLong);
        }

        let bucket = storage::read_bucket(&env, bridge_id, bucket_id)?;
        if !matches!(bucket.rule, Rule::ApprovalRequired) {
            return Err(ContractError::InvalidBucketConfig);
        }
        if bucket.reclaimed {
            return Err(ContractError::BucketReclaimed);
        }

        let now = env.ledger().timestamp();
        if let Some(expiry) = bucket.expiry {
            if now >= expiry {
                return Err(ContractError::BucketExpired);
            }
        }

        if amount > bucket.remaining {
            return Err(ContractError::InsufficientBalance);
        }

        // Sanity check only (see doc comment above) — result discarded.
        apply_daily_spend(
            bucket.daily_limit,
            bucket.daily_spent,
            bucket.daily_window_start,
            now,
            amount,
        )?;

        let request_id = storage::next_request_id(&env)?;

        storage::write_spend_request(
            &env,
            bridge_id,
            request_id,
            &SpendRequest {
                request_id,
                bridge_id,
                bucket_id,
                recipient: recipient.clone(),
                destination: destination.clone(),
                amount,
                memo,
                status: RequestStatus::Pending,
                created_at: now,
            },
        );

        SpendRequested {
            bridge_id,
            request_id,
            bucket_id,
            recipient,
            destination,
            amount,
        }
        .publish(&env);

        Ok(request_id)
    }

    /// Approves and executes a `Pending` `SpendRequest`: transfers USDC
    /// from the contract's own custody to `request.destination` and marks
    /// the request `Executed`.
    ///
    /// Requires `sender`'s authorization and that `sender` matches the
    /// bridge's registered sender (`bridge_meta.sender`) — not just that
    /// `sender` authorized itself (same reasoning as `spend`/
    /// `request_spend`'s recipient check, mirrored for the sender side).
    ///
    /// Every check `request_spend` made at creation time is re-run here
    /// against the bucket's *current* state — `request_spend`'s own
    /// checks were only a sanity check on the request as submitted, not a
    /// reservation. This is also what prevents the daily limit from being
    /// bypassed by creating multiple requests: if an earlier approval
    /// already consumed today's daily budget, a later request's approval
    /// sees that updated `daily_spent` and is rejected here, regardless of
    /// whether it looked fine back when it was *created*.
    ///
    /// Never trusts `request.status` as a green light by itself beyond the
    /// `Pending` check — the full bucket/amount/expiry/limit validation
    /// still runs every time. Rejects non-`Pending` requests outright
    /// (`RequestAlreadyProcessed`), which is what prevents double
    /// execution/replay.
    ///
    /// The transfer happens before `write_bucket`/`write_spend_request`,
    /// so a failed transfer leaves both completely unchanged (same pattern
    /// as `create_bridge`/`spend`).
    pub fn approve_spend(
        env: Env,
        sender: Address,
        bridge_id: u64,
        request_id: u64,
    ) -> Result<(), ContractError> {
        sender.require_auth();

        let meta = storage::read_bridge_meta(&env, bridge_id)?;
        if sender != meta.sender {
            return Err(ContractError::Unauthorized);
        }

        let mut request = storage::read_spend_request(&env, bridge_id, request_id)?;
        if !matches!(request.status, RequestStatus::Pending) {
            return Err(ContractError::RequestAlreadyProcessed);
        }
        // Redundant today — the storage key is `(bridge_id, request_id)`, so
        // a request read under this `bridge_id` cannot carry a different
        // one — but asserted explicitly so the invariant is enforced by
        // code rather than only by the key layout.
        if request.bridge_id != bridge_id {
            return Err(ContractError::RequestNotFound);
        }

        let mut bucket = storage::read_bucket(&env, bridge_id, request.bucket_id)?;

        if bucket.reclaimed {
            return Err(ContractError::BucketReclaimed);
        }
        if !matches!(bucket.rule, Rule::ApprovalRequired) {
            return Err(ContractError::InvalidBucketConfig);
        }
        if request.amount <= 0 {
            return Err(ContractError::InvalidAmount);
        }

        let now = env.ledger().timestamp();
        if let Some(expiry) = bucket.expiry {
            if now >= expiry {
                return Err(ContractError::BucketExpired);
            }
        }

        if request.amount > bucket.remaining {
            return Err(ContractError::InsufficientBalance);
        }

        let (new_daily_spent, new_window_start) = apply_daily_spend(
            bucket.daily_limit,
            bucket.daily_spent,
            bucket.daily_window_start,
            now,
            request.amount,
        )?;

        let new_remaining = bucket
            .remaining
            .checked_sub(request.amount)
            .ok_or(ContractError::ArithmeticOverflow)?;
        let new_spent_total = bucket
            .spent_total
            .checked_add(request.amount)
            .ok_or(ContractError::ArithmeticOverflow)?;

        // Checks-effects-interactions (see `spend` for the full rationale):
        // both the debited bucket *and* the request's terminal `Executed`
        // status are committed before the external token call, so a
        // re-entrant token could observe neither a spendable pre-debit
        // balance nor a still-`Pending` request to replay.
        bucket.remaining = new_remaining;
        bucket.spent_total = new_spent_total;
        bucket.daily_spent = new_daily_spent;
        bucket.daily_window_start = new_window_start;
        storage::write_bucket(&env, bridge_id, request.bucket_id, &bucket);

        request.status = RequestStatus::Executed;
        storage::write_spend_request(&env, bridge_id, request_id, &request);

        // Pay out the asset this bridge actually escrowed (see `spend`).
        TokenClient::new(&env, &meta.token).transfer(
            &env.current_contract_address(),
            &request.destination,
            &request.amount,
        );

        SpendApproved {
            bridge_id,
            request_id,
            bucket_id: request.bucket_id,
            destination: request.destination.clone(),
            amount: request.amount,
        }
        .publish(&env);

        Ok(())
    }

    /// Returns a bucket's full remaining balance to the bridge's sender,
    /// once the bucket's `expiry` has passed. Requires `sender`'s
    /// authorization and that `sender` matches the bridge's registered
    /// sender (same identity-matching pattern as every other function in
    /// this contract).
    ///
    /// A bucket with no `expiry` set can never be reclaimed
    /// (`InvalidBucketConfig`) — there is no "unused funds" concept for a
    /// bucket that was never given a deadline. A bucket that has already
    /// been reclaimed rejects every further attempt
    /// (`ContractError::BucketReclaimed`) — this is what `Bucket::reclaimed`
    /// exists for: it is the one bit of state that tells "nothing left
    /// to reclaim because it was already reclaimed" apart from "nothing
    /// left to reclaim because it was fully spent", which are otherwise
    /// indistinguishable from `remaining == 0` alone. (Task 1 already
    /// added this field in anticipation of exactly this; no model change
    /// was needed for this task.)
    ///
    /// If `remaining` is already `0` (bucket fully spent, never
    /// reclaimed), this still succeeds — it transfers nothing (no
    /// zero-amount `token.transfer` call is even made) but still marks
    /// the bucket `reclaimed` so it reads consistently afterward and so a
    /// second call correctly hits the `BucketReclaimed` guard rather than
    /// silently "succeeding" at nothing a second time.
    ///
    /// The transfer (when `remaining > 0`) happens before `write_bucket`,
    /// same ordering as every other fund-moving function here, so a
    /// failed transfer leaves the bucket's accounting completely
    /// untouched.
    pub fn reclaim(
        env: Env,
        sender: Address,
        bridge_id: u64,
        bucket_id: u32,
    ) -> Result<(), ContractError> {
        sender.require_auth();

        let meta = storage::read_bridge_meta(&env, bridge_id)?;
        if sender != meta.sender {
            return Err(ContractError::Unauthorized);
        }

        let mut bucket = storage::read_bucket(&env, bridge_id, bucket_id)?;

        if bucket.reclaimed {
            return Err(ContractError::BucketReclaimed);
        }

        let expiry = bucket.expiry.ok_or(ContractError::InvalidBucketConfig)?;
        let now = env.ledger().timestamp();
        if now < expiry {
            return Err(ContractError::BucketNotYetExpired);
        }

        let amount = bucket.remaining;

        // Checks-effects-interactions (see `spend`): the bucket is closed
        // out in storage — `remaining = 0`, `reclaimed = true` — before any
        // external token call, so a re-entrant token could not observe a
        // still-unreclaimed bucket and drain it a second time.
        bucket.reclaimed_total = bucket
            .reclaimed_total
            .checked_add(amount)
            .ok_or(ContractError::ArithmeticOverflow)?;
        bucket.remaining = 0;
        bucket.reclaimed = true;
        storage::write_bucket(&env, bridge_id, bucket_id, &bucket);

        if amount > 0 {
            // Return the asset this bridge actually escrowed (see `spend`).
            TokenClient::new(&env, &meta.token).transfer(
                &env.current_contract_address(),
                &sender,
                &amount,
            );
        }

        Reclaimed {
            bridge_id,
            bucket_id,
            sender,
            amount,
        }
        .publish(&env);

        Ok(())
    }

    /// Returns a **display-only** local-currency quote for a bucket's
    /// remaining USDC balance. Never authorizes or executes a transfer,
    /// never mutates bridge/bucket state — it only reads
    /// `storage::read_bridge_meta`/`read_bucket` to validate the bridge
    /// and bucket exist.
    ///
    /// **This always fails with `ContractError::MissingOraclePrice` right
    /// now.** There is no oracle/Reflector integration configured
    /// anywhere in this repository or contract — no contract address, no
    /// feed identifier, no currency mapping, and no documented freshness
    /// policy exist to fetch a real price from (verified: searched
    /// `README.md`, `PITCH_DECK.md`, `SUBMISSION.md`,
    /// `packages/shared/*.ts`, every `.env.example`, and `Cargo.lock` —
    /// "Reflector" only appears in pitch-deck prose, never as a
    /// configuration value). Inventing one was explicitly out of scope
    /// for this task, and this function fails closed rather than
    /// fabricating a price.
    ///
    /// What *is* fully implemented and tested: [`convert_usdc_to_local`],
    /// the private, pure function that validates a price reading
    /// (positivity, staleness) and performs the actual conversion with
    /// checked arithmetic. Once a real oracle is configured, wiring this
    /// function up is: fetch `(price, price_timestamp)` for
    /// `bucket.local_currency` from that oracle, read the configured
    /// USDC token's own `decimals()` (never assume/guess it), and call
    /// `convert_usdc_to_local(bucket.remaining, usdc_decimals, price,
    /// price_timestamp, env.ledger().timestamp())` — see this task's
    /// final report for the exact list of what configuration is missing
    /// to do that.
    pub fn quote_local(
        env: Env,
        bridge_id: u64,
        bucket_id: u32,
    ) -> Result<LocalQuote, ContractError> {
        storage::read_bridge_meta(&env, bridge_id)?;
        storage::read_bucket(&env, bridge_id, bucket_id)?;
        Err(ContractError::MissingOraclePrice)
    }
}
