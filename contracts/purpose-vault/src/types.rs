//! Contract data model.
//!
//! All financial amounts are `i128` (never floating-point). Identifiers use
//! the integer width implied by their storage key (see `storage::DataKey`):
//! bridge ids are `u64`, bucket ids are `u32` (a bucket's position within
//! its bridge), request ids are `u64` (globally unique, see
//! `storage::next_request_id`). Ledger timestamps are `u64`, matching
//! `Env::ledger().timestamp()`.
//!
//! `daily_limit` and `expiry` are `Option<_>`: `None` means "no limit" /
//! "never expires" rather than overloading `0` or `u64::MAX` as a sentinel,
//! which would be ambiguous (a bucket that legitimately caps daily spend at
//! exactly 0 is different from a bucket with no daily cap at all).

use soroban_sdk::{contracttype, Address, String, Vec};

/// How a bucket's funds may be spent.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Rule {
    /// Spendable to any destination, no restrictions beyond the bucket's own limits.
    Free,
    /// Spendable only to destinations on the bucket's `merchant_allowlist`.
    MerchantLocked,
    /// Every spend must go through a `SpendRequest` and be approved before executing.
    ApprovalRequired,
}

/// Caller-supplied bucket configuration, as given to the (not yet
/// implemented) `create_bridge` function. Distinct from `Bucket`, which is
/// the bucket's persisted, mutable accounting state.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BucketInput {
    pub name: String,
    pub category: String,
    /// The bucket's total allocation. Must be a positive amount of the
    /// configured USDC token; validated by `create_bridge`, not here.
    pub cap: i128,
    pub rule: Rule,
    /// `None` means no daily spending cap.
    pub daily_limit: Option<i128>,
    /// Ledger timestamp after which the bucket can no longer be spent from.
    /// `None` means the bucket never expires.
    pub expiry: Option<u64>,
    /// ISO-4217-style currency code used for `quote_local` display/FX
    /// purposes only; the bucket is always denominated and settled in USDC.
    pub local_currency: String,
}

/// A bucket's persisted accounting state.
///
/// Invariant every future mutating function must preserve:
/// `allocated == remaining + spent_total + reclaimed_total`.
/// See the module-level accounting notes in `lib.rs` for the full rule set.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Bucket {
    /// This bucket's position within its parent bridge (see `storage::DataKey::Bucket`).
    /// The owning bridge's id is not duplicated here — it is always known
    /// from context (the `BridgeMeta`/`Bridge` this bucket is read through).
    pub bucket_id: u32,
    pub name: String,
    pub category: String,
    pub rule: Rule,
    /// The bucket's original allocation. Fixed at creation; never changes.
    pub allocated: i128,
    /// Funds still available to spend or reclaim: `allocated - spent_total - reclaimed_total`.
    pub remaining: i128,
    /// Cumulative amount successfully spent out of this bucket, ever.
    pub spent_total: i128,
    /// Cumulative amount reclaimed back to the sender, ever.
    pub reclaimed_total: i128,
    /// `None` means no daily spending cap.
    pub daily_limit: Option<i128>,
    /// Amount spent within the current daily window (`daily_window_start`).
    /// Resets to 0 whenever a spend lands in a new window.
    pub daily_spent: i128,
    /// Ledger timestamp marking the start of the current daily window.
    pub daily_window_start: u64,
    /// `None` means the bucket never expires.
    pub expiry: Option<u64>,
    /// Once true, the bucket is fully reclaimed and can no longer be spent from.
    pub reclaimed: bool,
    /// Addresses this bucket may pay out to. Only meaningful when
    /// `rule == Rule::MerchantLocked`; empty for `Free` and `ApprovalRequired`
    /// buckets (which don't restrict by destination at the allowlist level).
    pub merchant_allowlist: Vec<Address>,
    pub local_currency: String,
}

/// A bridge's identity and configuration, independent of its buckets.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BridgeMeta {
    pub bridge_id: u64,
    pub sender: Address,
    pub recipient: Address,
    /// The USDC SAC address that was configured for this contract instance
    /// at the time this bridge was created (see `storage::get_usdc_token`).
    pub token: Address,
    /// Number of buckets under this bridge, i.e. the valid range of
    /// `storage::DataKey::Bucket(bridge_id, _)` indices is `0..bucket_count`.
    pub bucket_count: u32,
    pub created_at: u64,
}

/// The public, assembled view of a bridge: its metadata plus every one of
/// its buckets. This is what a read-only `get_bridge` (not yet implemented)
/// would return to a caller.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Bridge {
    pub meta: BridgeMeta,
    pub buckets: Vec<Bucket>,
}

/// Lifecycle state of a `SpendRequest`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum RequestStatus {
    /// Created, awaiting approval/execution.
    Pending,
    /// Approved and executed; terminal state (see `ContractError::RequestAlreadyProcessed`).
    Executed,
}

/// A pending or completed spend request against an `ApprovalRequired` bucket.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SpendRequest {
    /// Globally unique across the whole contract (see `storage::next_request_id`).
    pub request_id: u64,
    pub bridge_id: u64,
    pub bucket_id: u32,
    /// The recipient initiating this request.
    pub recipient: Address,
    /// Where the funds would go if approved and executed.
    pub destination: Address,
    pub amount: i128,
    pub memo: String,
    pub status: RequestStatus,
    pub created_at: u64,
}

/// A display-only local-currency quote for a bucket's remaining USDC.
///
/// **Not a price guarantee and not a payment.** `quote_local` (see
/// `lib.rs`) never authorizes or executes a transfer and never mutates
/// bridge/bucket state — this type only carries a conversion result back
/// to the caller.
///
/// No real oracle integration exists in this contract yet (see this
/// task's final report for exactly what's missing), so nothing can
/// construct a real `LocalQuote` today; this type documents the shape a
/// future, wired-in `quote_local` would return.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LocalQuote {
    pub bridge_id: u64,
    pub bucket_id: u32,
    pub local_currency: String,
    /// The USDC amount being quoted, in the configured token's own base
    /// units (see `TokenInterface::decimals`).
    pub usdc_amount: i128,
    /// `usdc_amount` converted to `local_currency`, in that currency's
    /// smallest unit, per whatever conversion convention the oracle
    /// integration that produced it actually used.
    pub local_amount: i128,
    /// The raw oracle price reading used for this conversion.
    pub price: i128,
    /// The ledger timestamp the oracle reported for `price`.
    pub price_timestamp: u64,
}
