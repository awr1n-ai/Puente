//! Centralized contract error codes.
//!
//! Every discriminant below is a stable, frozen wire value. Once a number
//! ships, it must never be reassigned to a different variant — client code
//! (bindings, the backend, the frontend) matches on these numbers directly.
//! New error cases must only ever take the next unused number; never reuse
//! or renumber an existing one, even if a variant is later deprecated.
//!
//! No prior ContractError numbering exists anywhere in the project history
//! (verified: `packages/shared/types.ts` only had `ContractError = unknown`
//! as a placeholder) — this is the first and therefore authoritative
//! numbering for this contract.

use soroban_sdk::contracterror;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum ContractError {
    /// The caller is not authorized to perform the requested operation.
    Unauthorized = 1,
    /// A supplied amount is zero, negative, or otherwise invalid for the operation.
    InvalidAmount = 2,
    /// The supplied token is not the contract's configured USDC token.
    UnsupportedToken = 3,
    /// A bucket input or configuration failed validation.
    InvalidBucketConfig = 4,
    /// No bridge exists for the given bridge id.
    BridgeNotFound = 5,
    /// No bucket exists for the given (bridge id, bucket id) pair.
    BucketNotFound = 6,
    /// No spend request exists for the given (bridge id, request id) pair.
    RequestNotFound = 7,
    /// The spend request has already been executed and cannot be processed again.
    RequestAlreadyProcessed = 8,
    /// The bucket does not have enough remaining balance to cover the requested amount.
    InsufficientBalance = 9,
    /// The spend would exceed the bucket's configured daily spending limit.
    ExceededSpendingLimit = 10,
    /// The bucket's expiry timestamp has passed.
    BucketExpired = 11,
    /// The bucket has already been reclaimed and can no longer be spent from.
    BucketReclaimed = 12,
    /// The destination is not on the bucket's merchant allowlist.
    InvalidMerchant = 13,
    /// A string input (name, category, currency code, memo, ...) exceeds its maximum length.
    InputTooLong = 14,
    /// No oracle price is available for the requested conversion.
    MissingOraclePrice = 15,
    /// The available oracle price is older than the contract's staleness tolerance.
    StaleOraclePrice = 16,
    /// A checked arithmetic operation overflowed.
    ArithmeticOverflow = 17,
    /// Contract storage is missing required configuration (e.g. the USDC token was never set).
    StorageError = 18,
    /// The supplied recipient address is not acceptable (e.g. it is the
    /// contract's own address). Added in the `create_bridge` task; no
    /// existing variant fit a bridge-level recipient check.
    InvalidRecipient = 19,
    /// An oracle responded, but with a price that is not usable (zero or
    /// negative) — distinct from `MissingOraclePrice` (no data at all) and
    /// `StaleOraclePrice` (old data). Added in the `quote_local` task.
    InvalidOraclePrice = 20,
    /// A `reclaim` attempt was made before the bucket's expiry — the
    /// inverse condition of `BucketExpired`, which is why it needed its
    /// own variant rather than overloading that one in reverse. Added in
    /// the `reclaim` task.
    BucketNotYetExpired = 21,
}
