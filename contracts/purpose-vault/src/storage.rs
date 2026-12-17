//! Storage keys and typed ledger read/write helpers.
//!
//! Rules enforced by this module (not just documented — see the function
//! bodies below):
//!   - Read helpers never create or mutate a record; a missing record is a
//!     controlled `ContractError`, never a default/zero value conjured on
//!     read (the one exception, by design: the request counter — see
//!     `next_request_id` — since "no requests yet" legitimately means 0).
//!   - Read helpers never call `extend_ttl`; only writes do, since a write
//!     is already touching the entry and bumping its rent-relevant TTL at
//!     that point is the standard, expected cost of writing, not an
//!     "unnecessary refresh."
//!   - Composite keys (`BridgeMeta`, `Bucket`, `SpendRequest`) isolate
//!     every bridge/bucket/request from every other by construction: two
//!     different `u64`/`u32` key components can never collide with each
//!     other inside the same `DataKey` variant.
//!   - Counters use checked arithmetic and surface overflow as
//!     `ContractError::ArithmeticOverflow` rather than panicking or wrapping.

use soroban_sdk::{contracttype, Address, Env};

use crate::errors::ContractError;
use crate::types::{BridgeMeta, Bucket, SpendRequest};

/// Collision-safe storage keys. `UsdcToken` and `RequestCounter` are
/// singletons (no payload); `BridgeMeta`, `Bucket`, and `SpendRequest` are
/// composite keys that isolate records by bridge (and, for buckets and
/// requests, by their own id within that bridge).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    /// Instance storage: the configured USDC SAC address. Immutable contract
    /// configuration, not a per-bridge value.
    UsdcToken,
    /// Persistent storage: `BridgeMeta` for a given bridge id.
    BridgeMeta(u64),
    /// Persistent storage: `Bucket` at (bridge id, bucket id).
    Bucket(u64, u32),
    /// Persistent storage: `SpendRequest` at (bridge id, request id).
    SpendRequest(u64, u64),
    /// Persistent storage: the global monotonic request-id counter.
    RequestCounter,
    /// Persistent storage: the global monotonic bridge-id counter.
    ///
    /// Not part of Task 1's foundation (Task 1's storage requirements only
    /// asked for "allocating unique request IDs"); added here because
    /// `create_bridge` needs a bridge-id source and none existed. Mirrors
    /// `RequestCounter`/`next_request_id` exactly.
    BridgeCounter,
}

/// TTL threshold: extend once an entry has fewer than ~7 days of life left
/// (at Stellar's ~5s average ledger close time: `7 * 24 * 60 * 60 / 5`).
const TTL_THRESHOLD_LEDGERS: u32 = 120_960;
/// TTL target: extend entries back out to ~30 days of remaining life.
const TTL_EXTEND_TO_LEDGERS: u32 = 518_400;

// ---- USDC token configuration (instance storage) --------------------------

/// Stores the configured USDC SAC address. Called once, from the
/// constructor, and extends the instance's own TTL (which also covers the
/// contract's code) since this is the only write instance storage ever sees.
pub fn set_usdc_token(env: &Env, token: &Address) {
    env.storage().instance().set(&DataKey::UsdcToken, token);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD_LEDGERS, TTL_EXTEND_TO_LEDGERS);
}

/// Reads the configured USDC SAC address.
///
/// Returns `ContractError::StorageError` if it was never set — this should
/// be unreachable in practice, since Soroban guarantees `__constructor` runs
/// exactly once before any other entrypoint can execute, but the helper
/// stays honest about what it actually knows rather than assuming that.
pub fn get_usdc_token(env: &Env) -> Result<Address, ContractError> {
    env.storage()
        .instance()
        .get(&DataKey::UsdcToken)
        .ok_or(ContractError::StorageError)
}

// ---- Bridge metadata (persistent storage) ----------------------------------

pub fn read_bridge_meta(env: &Env, bridge_id: u64) -> Result<BridgeMeta, ContractError> {
    env.storage()
        .persistent()
        .get(&DataKey::BridgeMeta(bridge_id))
        .ok_or(ContractError::BridgeNotFound)
}

pub fn write_bridge_meta(env: &Env, bridge_id: u64, meta: &BridgeMeta) {
    let key = DataKey::BridgeMeta(bridge_id);
    env.storage().persistent().set(&key, meta);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD_LEDGERS, TTL_EXTEND_TO_LEDGERS);
}

// ---- Buckets (persistent storage) ------------------------------------------

pub fn read_bucket(env: &Env, bridge_id: u64, bucket_id: u32) -> Result<Bucket, ContractError> {
    env.storage()
        .persistent()
        .get(&DataKey::Bucket(bridge_id, bucket_id))
        .ok_or(ContractError::BucketNotFound)
}

pub fn write_bucket(env: &Env, bridge_id: u64, bucket_id: u32, bucket: &Bucket) {
    let key = DataKey::Bucket(bridge_id, bucket_id);
    env.storage().persistent().set(&key, bucket);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD_LEDGERS, TTL_EXTEND_TO_LEDGERS);
}

// ---- Spend requests (persistent storage) -----------------------------------

pub fn read_spend_request(
    env: &Env,
    bridge_id: u64,
    request_id: u64,
) -> Result<SpendRequest, ContractError> {
    env.storage()
        .persistent()
        .get(&DataKey::SpendRequest(bridge_id, request_id))
        .ok_or(ContractError::RequestNotFound)
}

pub fn write_spend_request(env: &Env, bridge_id: u64, request_id: u64, request: &SpendRequest) {
    let key = DataKey::SpendRequest(bridge_id, request_id);
    env.storage().persistent().set(&key, request);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD_LEDGERS, TTL_EXTEND_TO_LEDGERS);
}

// ---- Request id allocation (persistent storage) ----------------------------

/// Allocates the next globally-unique request id. The counter is global
/// (not per-bridge) even though `SpendRequest` keys are scoped by bridge —
/// this guarantees request ids are unique contract-wide, which is useful if
/// a request ever needs to be referenced without also knowing its bridge.
///
/// A missing counter is treated as `0` (no requests allocated yet), which is
/// the one deliberate exception to "reads never conjure defaults": the
/// counter's whole purpose is to hand out the *next* value, and "no requests
/// yet" is not an error condition the way a missing bridge/bucket/request is.
pub fn next_request_id(env: &Env) -> Result<u64, ContractError> {
    let key = DataKey::RequestCounter;
    let current: u64 = env.storage().persistent().get(&key).unwrap_or(0);
    let next = current
        .checked_add(1)
        .ok_or(ContractError::ArithmeticOverflow)?;
    env.storage().persistent().set(&key, &next);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD_LEDGERS, TTL_EXTEND_TO_LEDGERS);
    Ok(next)
}

// ---- Bridge id allocation (persistent storage) -----------------------------

/// Allocates the next globally-unique bridge id. Same shape and the same
/// "missing counter means 0 allocated so far" exception as `next_request_id`.
pub fn next_bridge_id(env: &Env) -> Result<u64, ContractError> {
    let key = DataKey::BridgeCounter;
    let current: u64 = env.storage().persistent().get(&key).unwrap_or(0);
    let next = current
        .checked_add(1)
        .ok_or(ContractError::ArithmeticOverflow)?;
    env.storage().persistent().set(&key, &next);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD_LEDGERS, TTL_EXTEND_TO_LEDGERS);
    Ok(next)
}
