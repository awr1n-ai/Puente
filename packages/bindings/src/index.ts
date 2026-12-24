import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76",
  }
} as const







/**
 * How a bucket's funds may be spent.
 */
export type Rule = {tag: "Free", values: void} | {tag: "MerchantLocked", values: void} | {tag: "ApprovalRequired", values: void};


/**
 * The public, assembled view of a bridge: its metadata plus every one of
 * its buckets. This is what a read-only `get_bridge` (not yet implemented)
 * would return to a caller.
 */
export interface Bridge {
  buckets: Array<Bucket>;
  meta: BridgeMeta;
}


/**
 * A bucket's persisted accounting state.
 * 
 * Invariant every future mutating function must preserve:
 * `allocated == remaining + spent_total + reclaimed_total`.
 * See the module-level accounting notes in `lib.rs` for the full rule set.
 */
export interface Bucket {
  /**
 * The bucket's original allocation. Fixed at creation; never changes.
 */
allocated: i128;
  /**
 * This bucket's position within its parent bridge (see `storage::DataKey::Bucket`).
 * The owning bridge's id is not duplicated here — it is always known
 * from context (the `BridgeMeta`/`Bridge` this bucket is read through).
 */
bucket_id: u32;
  category: string;
  /**
 * `None` means no daily spending cap.
 */
daily_limit: Option<i128>;
  /**
 * Amount spent within the current daily window (`daily_window_start`).
 * Resets to 0 whenever a spend lands in a new window.
 */
daily_spent: i128;
  /**
 * Ledger timestamp marking the start of the current daily window.
 */
daily_window_start: u64;
  /**
 * `None` means the bucket never expires.
 */
expiry: Option<u64>;
  local_currency: string;
  /**
 * Addresses this bucket may pay out to. Only meaningful when
 * `rule == Rule::MerchantLocked`; empty for `Free` and `ApprovalRequired`
 * buckets (which don't restrict by destination at the allowlist level).
 */
merchant_allowlist: Array<string>;
  name: string;
  /**
 * Once true, the bucket is fully reclaimed and can no longer be spent from.
 */
reclaimed: boolean;
  /**
 * Cumulative amount reclaimed back to the sender, ever.
 */
reclaimed_total: i128;
  /**
 * Funds still available to spend or reclaim: `allocated - spent_total - reclaimed_total`.
 */
remaining: i128;
  rule: Rule;
  /**
 * Cumulative amount successfully spent out of this bucket, ever.
 */
spent_total: i128;
}


/**
 * A bridge's identity and configuration, independent of its buckets.
 */
export interface BridgeMeta {
  bridge_id: u64;
  /**
 * Number of buckets under this bridge, i.e. the valid range of
 * `storage::DataKey::Bucket(bridge_id, _)` indices is `0..bucket_count`.
 */
bucket_count: u32;
  created_at: u64;
  recipient: string;
  sender: string;
  /**
 * The USDC SAC address that was configured for this contract instance
 * at the time this bridge was created (see `storage::get_usdc_token`).
 */
token: string;
}


/**
 * A display-only local-currency quote for a bucket's remaining USDC.
 * 
 * **Not a price guarantee and not a payment.** `quote_local` (see
 * `lib.rs`) never authorizes or executes a transfer and never mutates
 * bridge/bucket state — this type only carries a conversion result back
 * to the caller.
 * 
 * No real oracle integration exists in this contract yet (see this
 * task's final report for exactly what's missing), so nothing can
 * construct a real `LocalQuote` today; this type documents the shape a
 * future, wired-in `quote_local` would return.
 */
export interface LocalQuote {
  bridge_id: u64;
  bucket_id: u32;
  /**
 * `usdc_amount` converted to `local_currency`, in that currency's
 * smallest unit, per whatever conversion convention the oracle
 * integration that produced it actually used.
 */
local_amount: i128;
  local_currency: string;
  /**
 * The raw oracle price reading used for this conversion.
 */
price: i128;
  /**
 * The ledger timestamp the oracle reported for `price`.
 */
price_timestamp: u64;
  /**
 * The USDC amount being quoted, in the configured token's own base
 * units (see `TokenInterface::decimals`).
 */
usdc_amount: i128;
}


/**
 * Caller-supplied bucket configuration, as given to the (not yet
 * implemented) `create_bridge` function. Distinct from `Bucket`, which is
 * the bucket's persisted, mutable accounting state.
 */
export interface BucketInput {
  /**
 * The bucket's total allocation. Must be a positive amount of the
 * configured USDC token; validated by `create_bridge`, not here.
 */
cap: i128;
  category: string;
  /**
 * `None` means no daily spending cap.
 */
daily_limit: Option<i128>;
  /**
 * Ledger timestamp after which the bucket can no longer be spent from.
 * `None` means the bucket never expires.
 */
expiry: Option<u64>;
  /**
 * ISO-4217-style currency code used for `quote_local` display/FX
 * purposes only; the bucket is always denominated and settled in USDC.
 */
local_currency: string;
  name: string;
  rule: Rule;
}

export const ContractError = {
  /**
   * The caller is not authorized to perform the requested operation.
   */
  1: {message:"Unauthorized"},
  /**
   * A supplied amount is zero, negative, or otherwise invalid for the operation.
   */
  2: {message:"InvalidAmount"},
  /**
   * The supplied token is not the contract's configured USDC token.
   */
  3: {message:"UnsupportedToken"},
  /**
   * A bucket input or configuration failed validation.
   */
  4: {message:"InvalidBucketConfig"},
  /**
   * No bridge exists for the given bridge id.
   */
  5: {message:"BridgeNotFound"},
  /**
   * No bucket exists for the given (bridge id, bucket id) pair.
   */
  6: {message:"BucketNotFound"},
  /**
   * No spend request exists for the given (bridge id, request id) pair.
   */
  7: {message:"RequestNotFound"},
  /**
   * The spend request has already been executed and cannot be processed again.
   */
  8: {message:"RequestAlreadyProcessed"},
  /**
   * The bucket does not have enough remaining balance to cover the requested amount.
   */
  9: {message:"InsufficientBalance"},
  /**
   * The spend would exceed the bucket's configured daily spending limit.
   */
  10: {message:"ExceededSpendingLimit"},
  /**
   * The bucket's expiry timestamp has passed.
   */
  11: {message:"BucketExpired"},
  /**
   * The bucket has already been reclaimed and can no longer be spent from.
   */
  12: {message:"BucketReclaimed"},
  /**
   * The destination is not on the bucket's merchant allowlist.
   */
  13: {message:"InvalidMerchant"},
  /**
   * A string input (name, category, currency code, memo, ...) exceeds its maximum length.
   */
  14: {message:"InputTooLong"},
  /**
   * No oracle price is available for the requested conversion.
   */
  15: {message:"MissingOraclePrice"},
  /**
   * The available oracle price is older than the contract's staleness tolerance.
   */
  16: {message:"StaleOraclePrice"},
  /**
   * A checked arithmetic operation overflowed.
   */
  17: {message:"ArithmeticOverflow"},
  /**
   * Contract storage is missing required configuration (e.g. the USDC token was never set).
   */
  18: {message:"StorageError"},
  /**
   * The supplied recipient address is not acceptable (e.g. it is the
   * contract's own address). Added in the `create_bridge` task; no
   * existing variant fit a bridge-level recipient check.
   */
  19: {message:"InvalidRecipient"},
  /**
   * An oracle responded, but with a price that is not usable (zero or
   * negative) — distinct from `MissingOraclePrice` (no data at all) and
   * `StaleOraclePrice` (old data). Added in the `quote_local` task.
   */
  20: {message:"InvalidOraclePrice"},
  /**
   * A `reclaim` attempt was made before the bucket's expiry — the
   * inverse condition of `BucketExpired`, which is why it needed its
   * own variant rather than overloading that one in reverse. Added in
   * the `reclaim` task.
   */
  21: {message:"BucketNotYetExpired"}
}

export interface Client {
  /**
   * Construct and simulate a spend transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Spends directly from a bucket whose rule permits it: `Free` (any
   * destination) or `MerchantLocked` (destination must be on
   * `merchant_allowlist`). `ApprovalRequired` buckets reject direct
   * spends — use `request_spend`/`approve_spend` instead.
   * 
   * Requires `recipient`'s authorization, **and** that `recipient` is
   * the bridge's actual registered recipient
   * (`bridge_meta.recipient`) — `require_auth()` alone only proves the
   * caller controls the address they supplied, not that the address
   * they supplied is the one this bridge actually belongs to. Every
   * function added in this task checks both, the same pattern
   * `create_bridge` already established for `sender`.
   * 
   * All validation (including the token transfer itself, which is the
   * one step that can fail *after* a bucket is loaded) happens before
   * `write_bucket` is called, so a failed transfer or a validation
   * failure never leaves the bucket's accounting partially updated —
   * reinforcing the automatic rollback Soroban already guarantees on
   * any panic/error during this invocation.
   */
  spend: ({recipient, bridge_id, bucket_id, destination, amount}: {recipient: string, bridge_id: u64, bucket_id: u32, destination: string, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a reclaim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Returns a bucket's full remaining balance to the bridge's sender,
   * once the bucket's `expiry` has passed. Requires `sender`'s
   * authorization and that `sender` matches the bridge's registered
   * sender (same identity-matching pattern as every other function in
   * this contract).
   * 
   * A bucket with no `expiry` set can never be reclaimed
   * (`InvalidBucketConfig`) — there is no "unused funds" concept for a
   * bucket that was never given a deadline. A bucket that has already
   * been reclaimed rejects every further attempt
   * (`ContractError::BucketReclaimed`) — this is what `Bucket::reclaimed`
   * exists for: it is the one bit of state that tells "nothing left
   * to reclaim because it was already reclaimed" apart from "nothing
   * left to reclaim because it was fully spent", which are otherwise
   * indistinguishable from `remaining == 0` alone. (Task 1 already
   * added this field in anticipation of exactly this; no model change
   * was needed for this task.)
   * 
   * If `remaining` is already `0` (bucket fully spent, never
   * reclaimed), this still succeeds — it 
   */
  reclaim: ({sender, bridge_id, bucket_id}: {sender: string, bridge_id: u64, bucket_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_bridge transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Returns a bridge's metadata and every one of its buckets, in
   * ascending `bucket_id` order (deterministic by construction, since
   * buckets are read for `0..meta.bucket_count` in order).
   * 
   * Read-only: built entirely from `storage::read_bridge_meta` and
   * `storage::read_bucket`, neither of which mutates storage or extends
   * any TTL (see `storage.rs`).
   */
  get_bridge: ({bridge_id}: {bridge_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Bridge>>>

  /**
   * Construct and simulate a usdc_token transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Returns the configured USDC token address.
   * 
   * This is a plain configuration getter, not one of the eight planned
   * business entrypoints — it exists so the constructor's behavior is
   * independently observable/testable through the contract's public
   * interface rather than only by reaching into storage internals.
   */
  usdc_token: (options?: MethodOptions) => Promise<AssembledTransaction<Result<string>>>

  /**
   * Construct and simulate a quote_local transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Returns a **display-only** local-currency quote for a bucket's
   * remaining USDC balance. Never authorizes or executes a transfer,
   * never mutates bridge/bucket state — it only reads
   * `storage::read_bridge_meta`/`read_bucket` to validate the bridge
   * and bucket exist.
   * 
   * **This always fails with `ContractError::MissingOraclePrice` right
   * now.** There is no oracle/Reflector integration configured
   * anywhere in this repository or contract — no contract address, no
   * feed identifier, no currency mapping, and no documented freshness
   * policy exist to fetch a real price from (verified: searched
   * `README.md`, `PITCH_DECK.md`, `SUBMISSION.md`,
   * `packages/shared/*.ts`, every `.env.example`, and `Cargo.lock` —
   * "Reflector" only appears in pitch-deck prose, never as a
   * configuration value). Inventing one was explicitly out of scope
   * for this task, and this function fails closed rather than
   * fabricating a price.
   * 
   * What *is* fully implemented and tested: [`convert_usdc_to_local`],
   * the private, pure function that validates a price reading
   * 
   */
  quote_local: ({bridge_id, bucket_id}: {bridge_id: u64, bucket_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<LocalQuote>>>

  /**
   * Construct and simulate a approve_spend transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Approves and executes a `Pending` `SpendRequest`: transfers USDC
   * from the contract's own custody to `request.destination` and marks
   * the request `Executed`.
   * 
   * Requires `sender`'s authorization and that `sender` matches the
   * bridge's registered sender (`bridge_meta.sender`) — not just that
   * `sender` authorized itself (same reasoning as `spend`/
   * `request_spend`'s recipient check, mirrored for the sender side).
   * 
   * Every check `request_spend` made at creation time is re-run here
   * against the bucket's *current* state — `request_spend`'s own
   * checks were only a sanity check on the request as submitted, not a
   * reservation. This is also what prevents the daily limit from being
   * bypassed by creating multiple requests: if an earlier approval
   * already consumed today's daily budget, a later request's approval
   * sees that updated `daily_spent` and is rejected here, regardless of
   * whether it looked fine back when it was *created*.
   * 
   * Never trusts `request.status` as a green light by itself beyond the
   * `Pending` check — the full bucke
   */
  approve_spend: ({sender, bridge_id, request_id}: {sender: string, bridge_id: u64, request_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a create_bridge transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Creates a bridge and all of its spending buckets in one call, and
   * escrows the full allocation by transferring exactly `total_allocated`
   * USDC from `sender` to this contract's own address, using the
   * configured token's standard SEP-41 `transfer`.
   * 
   * Requires `sender`'s authorization (`sender.require_auth()`). The
   * subsequent `token.transfer(sender, contract, total)` call relies on
   * the token contract's own internal authorization check for `sender`
   * (standard for any SEP-41/Stellar Asset Contract implementation) —
   * this function does not need to, and does not, separately re-check
   * that transfer's authorization itself.
   * 
   * All validation happens *before* the transfer is attempted, so an
   * invalid request never reaches the token contract at all. The
   * transfer itself happens *before* any storage write, so that if it
   * fails (e.g. insufficient balance — the token contract panics rather
   * than returning an error for that case, per the SEP-41 interface),
   * nothing has been written yet. Either way, Soroban's execution model
   * rolls back
   */
  create_bridge: ({sender, recipient, buckets}: {sender: string, recipient: string, buckets: Array<BucketInput>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u64>>>

  /**
   * Construct and simulate a request_spend transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Creates a `Pending` `SpendRequest` against an `ApprovalRequired`
   * bucket. **Never transfers tokens or changes `spent_total`/
   * `remaining`/`daily_spent`** — those only change when the sender
   * later calls `approve_spend`.
   * 
   * Validates destination, amount, expiry, and remaining allocation
   * against the bucket's *current* state, and runs the same daily-limit
   * check `spend`/`approve_spend` use — but only as a fail-fast sanity
   * check on the request as submitted. It is **not** the authoritative
   * gate: nothing here is reserved or persisted, so creating several
   * pending requests can never by itself exceed the daily limit or the
   * remaining allocation. The authoritative check happens again, against
   * whatever the bucket's state is *at that moment*, inside
   * `approve_spend` — which is what actually prevents the limit from
   * being bypassed by stacking up requests (see its doc comment).
   * 
   * Requires `recipient`'s authorization and that `recipient` matches
   * the bridge's registered recipient (same pattern as `spend`).
   */
  request_spend: ({recipient, bridge_id, bucket_id, destination, amount, memo}: {recipient: string, bridge_id: u64, bucket_id: u32, destination: string, amount: i128, memo: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u64>>>

  /**
   * Construct and simulate a set_allowlist transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Replaces a `MerchantLocked` bucket's `merchant_allowlist` with
   * `merchants` in full (not an incremental add) — simplest semantics
   * for "configure permitted merchants", and lets duplicate/size
   * validation run against exactly what's being set rather than against
   * a merge with whatever was there before.
   * 
   * Requires `recipient`'s authorization and that `recipient` matches
   * the bridge's registered recipient (same pattern as `spend`).
   * 
   * The allowlist is already inspectable via `get_bridge` (`Bucket`'s
   * `merchant_allowlist` field is public) — no separate getter was
   * added for this task.
   */
  set_allowlist: ({recipient, bridge_id, bucket_id, merchants}: {recipient: string, bridge_id: u64, bucket_id: u32, merchants: Array<string>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {usdc_token}: {usdc_token: string},
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({usdc_token}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAABQAAAC1FbWl0dGVkIHdoZW4gYHNwZW5kYCBleGVjdXRlcyBhIGRpcmVjdCBzcGVuZC4AAAAAAAAAAAAABVNwZW50AAAAAAAAAQAAAAVzcGVudAAAAAAAAAUAAAAAAAAACWJyaWRnZV9pZAAAAAAAAAYAAAABAAAAAAAAAAlidWNrZXRfaWQAAAAAAAAEAAAAAQAAAAAAAAAJcmVjaXBpZW50AAAAAAAAEwAAAAAAAAAAAAAAC2Rlc3RpbmF0aW9uAAAAABMAAAAAAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAMhFbWl0dGVkIHdoZW4gYHJlY2xhaW1gIHJldHVybnMgYSBidWNrZXQncyByZW1haW5pbmcgZnVuZHMgKG9yLCBmb3IgYW4KYWxyZWFkeS1mdWxseS1zcGVudCBidWNrZXQsIGNsb3NlcyBpdCBvdXQgd2l0aCBub3RoaW5nIHRvIHRyYW5zZmVyIOKAlApgYW1vdW50YCBpcyBgMGAgaW4gdGhhdCBjYXNlLCBzZWUgYHJlY2xhaW1gJ3MgZG9jIGNvbW1lbnQpLgAAAAAAAAAJUmVjbGFpbWVkAAAAAAAAAQAAAAlyZWNsYWltZWQAAAAAAAAEAAAAAAAAAAlicmlkZ2VfaWQAAAAAAAAGAAAAAQAAAAAAAAAJYnVja2V0X2lkAAAAAAAABAAAAAEAAAAAAAAABnNlbmRlcgAAAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAQNFbWl0dGVkIG9uY2UgYSBicmlkZ2UgYW5kIGFsbCBvZiBpdHMgYnVja2V0cyBoYXZlIGJlZW4gd3JpdHRlbiB0bwpzdG9yYWdlLiBgYnJpZGdlX2lkYCBpcyB0aGUgdG9waWMgc28gZG93bnN0cmVhbSBpbmRleGVycyBjYW4gZmlsdGVyIGJ5Cml0OyBldmVyeXRoaW5nIGVsc2UgaXMgaW5mb3JtYXRpb25hbCBldmVudCBkYXRhLCBub3Qgc3RhdGUgYW55b25lCnNob3VsZCByZWx5IG9uIGBnZXRfYnJpZGdlYCB0byByZS1kZXJpdmUgZnJvbSB0aGUgZXZlbnQuAAAAAAAAAAANQnJpZGdlQ3JlYXRlZAAAAAAAAAEAAAAOYnJpZGdlX2NyZWF0ZWQAAAAAAAUAAAAAAAAACWJyaWRnZV9pZAAAAAAAAAYAAAABAAAAAAAAAAZzZW5kZXIAAAAAABMAAAAAAAAAAAAAAAlyZWNpcGllbnQAAAAAAAATAAAAAAAAAAAAAAAMYnVja2V0X2NvdW50AAAABAAAAAAAAAAAAAAAD3RvdGFsX2FsbG9jYXRlZAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAEVFbWl0dGVkIHdoZW4gYGFwcHJvdmVfc3BlbmRgIGFwcHJvdmVzIGFuZCBleGVjdXRlcyBhIHBlbmRpbmcgcmVxdWVzdC4AAAAAAAAAAAAADVNwZW5kQXBwcm92ZWQAAAAAAAABAAAADnNwZW5kX2FwcHJvdmVkAAAAAAAFAAAAAAAAAAlicmlkZ2VfaWQAAAAAAAAGAAAAAQAAAAAAAAAKcmVxdWVzdF9pZAAAAAAABgAAAAEAAAAAAAAACWJ1Y2tldF9pZAAAAAAAAAQAAAAAAAAAAAAAAAtkZXN0aW5hdGlvbgAAAAATAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAIhFbWl0dGVkIHdoZW4gYHJlcXVlc3Rfc3BlbmRgIGNyZWF0ZXMgYSBuZXcgcGVuZGluZyByZXF1ZXN0LiBDcmVhdGluZyBhCnJlcXVlc3QgbmV2ZXIgbW92ZXMgdG9rZW5zIOKAlCBzZWUgYHJlcXVlc3Rfc3BlbmRgJ3MgZG9jIGNvbW1lbnQuAAAAAAAAAA5TcGVuZFJlcXVlc3RlZAAAAAAAAQAAAA9zcGVuZF9yZXF1ZXN0ZWQAAAAABgAAAAAAAAAJYnJpZGdlX2lkAAAAAAAABgAAAAEAAAAAAAAACnJlcXVlc3RfaWQAAAAAAAYAAAABAAAAAAAAAAlidWNrZXRfaWQAAAAAAAAEAAAAAAAAAAAAAAAJcmVjaXBpZW50AAAAAAAAEwAAAAAAAAAAAAAAC2Rlc3RpbmF0aW9uAAAAABMAAAAAAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAFdFbWl0dGVkIHdoZW4gYHNldF9hbGxvd2xpc3RgIHJlcGxhY2VzIGEgYE1lcmNoYW50TG9ja2VkYCBidWNrZXQncwpgbWVyY2hhbnRfYWxsb3dsaXN0YC4AAAAAAAAAABBBbGxvd2xpc3RVcGRhdGVkAAAAAQAAABFhbGxvd2xpc3RfdXBkYXRlZAAAAAAAAAMAAAAAAAAACWJyaWRnZV9pZAAAAAAAAAYAAAABAAAAAAAAAAlidWNrZXRfaWQAAAAAAAAEAAAAAQAAAAAAAAAObWVyY2hhbnRfY291bnQAAAAAAAQAAAAAAAAAAg==",
        "AAAAAAAAA/5TcGVuZHMgZGlyZWN0bHkgZnJvbSBhIGJ1Y2tldCB3aG9zZSBydWxlIHBlcm1pdHMgaXQ6IGBGcmVlYCAoYW55CmRlc3RpbmF0aW9uKSBvciBgTWVyY2hhbnRMb2NrZWRgIChkZXN0aW5hdGlvbiBtdXN0IGJlIG9uCmBtZXJjaGFudF9hbGxvd2xpc3RgKS4gYEFwcHJvdmFsUmVxdWlyZWRgIGJ1Y2tldHMgcmVqZWN0IGRpcmVjdApzcGVuZHMg4oCUIHVzZSBgcmVxdWVzdF9zcGVuZGAvYGFwcHJvdmVfc3BlbmRgIGluc3RlYWQuCgpSZXF1aXJlcyBgcmVjaXBpZW50YCdzIGF1dGhvcml6YXRpb24sICoqYW5kKiogdGhhdCBgcmVjaXBpZW50YCBpcwp0aGUgYnJpZGdlJ3MgYWN0dWFsIHJlZ2lzdGVyZWQgcmVjaXBpZW50CihgYnJpZGdlX21ldGEucmVjaXBpZW50YCkg4oCUIGByZXF1aXJlX2F1dGgoKWAgYWxvbmUgb25seSBwcm92ZXMgdGhlCmNhbGxlciBjb250cm9scyB0aGUgYWRkcmVzcyB0aGV5IHN1cHBsaWVkLCBub3QgdGhhdCB0aGUgYWRkcmVzcwp0aGV5IHN1cHBsaWVkIGlzIHRoZSBvbmUgdGhpcyBicmlkZ2UgYWN0dWFsbHkgYmVsb25ncyB0by4gRXZlcnkKZnVuY3Rpb24gYWRkZWQgaW4gdGhpcyB0YXNrIGNoZWNrcyBib3RoLCB0aGUgc2FtZSBwYXR0ZXJuCmBjcmVhdGVfYnJpZGdlYCBhbHJlYWR5IGVzdGFibGlzaGVkIGZvciBgc2VuZGVyYC4KCkFsbCB2YWxpZGF0aW9uIChpbmNsdWRpbmcgdGhlIHRva2VuIHRyYW5zZmVyIGl0c2VsZiwgd2hpY2ggaXMgdGhlCm9uZSBzdGVwIHRoYXQgY2FuIGZhaWwgKmFmdGVyKiBhIGJ1Y2tldCBpcyBsb2FkZWQpIGhhcHBlbnMgYmVmb3JlCmB3cml0ZV9idWNrZXRgIGlzIGNhbGxlZCwgc28gYSBmYWlsZWQgdHJhbnNmZXIgb3IgYSB2YWxpZGF0aW9uCmZhaWx1cmUgbmV2ZXIgbGVhdmVzIHRoZSBidWNrZXQncyBhY2NvdW50aW5nIHBhcnRpYWxseSB1cGRhdGVkIOKAlApyZWluZm9yY2luZyB0aGUgYXV0b21hdGljIHJvbGxiYWNrIFNvcm9iYW4gYWxyZWFkeSBndWFyYW50ZWVzIG9uCmFueSBwYW5pYy9lcnJvciBkdXJpbmcgdGhpcyBpbnZvY2F0aW9uLgAAAAAABXNwZW5kAAAAAAAABQAAAAAAAAAJcmVjaXBpZW50AAAAAAAAEwAAAAAAAAAJYnJpZGdlX2lkAAAAAAAABgAAAAAAAAAJYnVja2V0X2lkAAAAAAAABAAAAAAAAAALZGVzdGluYXRpb24AAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAQAAA+kAAAACAAAH0AAAAA1Db250cmFjdEVycm9yAAAA",
        "AAAAAAAABABSZXR1cm5zIGEgYnVja2V0J3MgZnVsbCByZW1haW5pbmcgYmFsYW5jZSB0byB0aGUgYnJpZGdlJ3Mgc2VuZGVyLApvbmNlIHRoZSBidWNrZXQncyBgZXhwaXJ5YCBoYXMgcGFzc2VkLiBSZXF1aXJlcyBgc2VuZGVyYCdzCmF1dGhvcml6YXRpb24gYW5kIHRoYXQgYHNlbmRlcmAgbWF0Y2hlcyB0aGUgYnJpZGdlJ3MgcmVnaXN0ZXJlZApzZW5kZXIgKHNhbWUgaWRlbnRpdHktbWF0Y2hpbmcgcGF0dGVybiBhcyBldmVyeSBvdGhlciBmdW5jdGlvbiBpbgp0aGlzIGNvbnRyYWN0KS4KCkEgYnVja2V0IHdpdGggbm8gYGV4cGlyeWAgc2V0IGNhbiBuZXZlciBiZSByZWNsYWltZWQKKGBJbnZhbGlkQnVja2V0Q29uZmlnYCkg4oCUIHRoZXJlIGlzIG5vICJ1bnVzZWQgZnVuZHMiIGNvbmNlcHQgZm9yIGEKYnVja2V0IHRoYXQgd2FzIG5ldmVyIGdpdmVuIGEgZGVhZGxpbmUuIEEgYnVja2V0IHRoYXQgaGFzIGFscmVhZHkKYmVlbiByZWNsYWltZWQgcmVqZWN0cyBldmVyeSBmdXJ0aGVyIGF0dGVtcHQKKGBDb250cmFjdEVycm9yOjpCdWNrZXRSZWNsYWltZWRgKSDigJQgdGhpcyBpcyB3aGF0IGBCdWNrZXQ6OnJlY2xhaW1lZGAKZXhpc3RzIGZvcjogaXQgaXMgdGhlIG9uZSBiaXQgb2Ygc3RhdGUgdGhhdCB0ZWxscyAibm90aGluZyBsZWZ0CnRvIHJlY2xhaW0gYmVjYXVzZSBpdCB3YXMgYWxyZWFkeSByZWNsYWltZWQiIGFwYXJ0IGZyb20gIm5vdGhpbmcKbGVmdCB0byByZWNsYWltIGJlY2F1c2UgaXQgd2FzIGZ1bGx5IHNwZW50Iiwgd2hpY2ggYXJlIG90aGVyd2lzZQppbmRpc3Rpbmd1aXNoYWJsZSBmcm9tIGByZW1haW5pbmcgPT0gMGAgYWxvbmUuIChUYXNrIDEgYWxyZWFkeQphZGRlZCB0aGlzIGZpZWxkIGluIGFudGljaXBhdGlvbiBvZiBleGFjdGx5IHRoaXM7IG5vIG1vZGVsIGNoYW5nZQp3YXMgbmVlZGVkIGZvciB0aGlzIHRhc2suKQoKSWYgYHJlbWFpbmluZ2AgaXMgYWxyZWFkeSBgMGAgKGJ1Y2tldCBmdWxseSBzcGVudCwgbmV2ZXIKcmVjbGFpbWVkKSwgdGhpcyBzdGlsbCBzdWNjZWVkcyDigJQgaXQgAAAAB3JlY2xhaW0AAAAAAwAAAAAAAAAGc2VuZGVyAAAAAAATAAAAAAAAAAlicmlkZ2VfaWQAAAAAAAAGAAAAAAAAAAlidWNrZXRfaWQAAAAAAAAEAAAAAQAAA+kAAAACAAAH0AAAAA1Db250cmFjdEVycm9yAAAA",
        "AAAAAAAAAVVSZXR1cm5zIGEgYnJpZGdlJ3MgbWV0YWRhdGEgYW5kIGV2ZXJ5IG9uZSBvZiBpdHMgYnVja2V0cywgaW4KYXNjZW5kaW5nIGBidWNrZXRfaWRgIG9yZGVyIChkZXRlcm1pbmlzdGljIGJ5IGNvbnN0cnVjdGlvbiwgc2luY2UKYnVja2V0cyBhcmUgcmVhZCBmb3IgYDAuLm1ldGEuYnVja2V0X2NvdW50YCBpbiBvcmRlcikuCgpSZWFkLW9ubHk6IGJ1aWx0IGVudGlyZWx5IGZyb20gYHN0b3JhZ2U6OnJlYWRfYnJpZGdlX21ldGFgIGFuZApgc3RvcmFnZTo6cmVhZF9idWNrZXRgLCBuZWl0aGVyIG9mIHdoaWNoIG11dGF0ZXMgc3RvcmFnZSBvciBleHRlbmRzCmFueSBUVEwgKHNlZSBgc3RvcmFnZS5yc2ApLgAAAAAAAApnZXRfYnJpZGdlAAAAAAABAAAAAAAAAAlicmlkZ2VfaWQAAAAAAAAGAAAAAQAAA+kAAAfQAAAABkJyaWRnZQAAAAAH0AAAAA1Db250cmFjdEVycm9yAAAA",
        "AAAAAAAAATFSZXR1cm5zIHRoZSBjb25maWd1cmVkIFVTREMgdG9rZW4gYWRkcmVzcy4KClRoaXMgaXMgYSBwbGFpbiBjb25maWd1cmF0aW9uIGdldHRlciwgbm90IG9uZSBvZiB0aGUgZWlnaHQgcGxhbm5lZApidXNpbmVzcyBlbnRyeXBvaW50cyDigJQgaXQgZXhpc3RzIHNvIHRoZSBjb25zdHJ1Y3RvcidzIGJlaGF2aW9yIGlzCmluZGVwZW5kZW50bHkgb2JzZXJ2YWJsZS90ZXN0YWJsZSB0aHJvdWdoIHRoZSBjb250cmFjdCdzIHB1YmxpYwppbnRlcmZhY2UgcmF0aGVyIHRoYW4gb25seSBieSByZWFjaGluZyBpbnRvIHN0b3JhZ2UgaW50ZXJuYWxzLgAAAAAAAAp1c2RjX3Rva2VuAAAAAAAAAAAAAQAAA+kAAAATAAAH0AAAAA1Db250cmFjdEVycm9yAAAA",
        "AAAAAAAABABSZXR1cm5zIGEgKipkaXNwbGF5LW9ubHkqKiBsb2NhbC1jdXJyZW5jeSBxdW90ZSBmb3IgYSBidWNrZXQncwpyZW1haW5pbmcgVVNEQyBiYWxhbmNlLiBOZXZlciBhdXRob3JpemVzIG9yIGV4ZWN1dGVzIGEgdHJhbnNmZXIsCm5ldmVyIG11dGF0ZXMgYnJpZGdlL2J1Y2tldCBzdGF0ZSDigJQgaXQgb25seSByZWFkcwpgc3RvcmFnZTo6cmVhZF9icmlkZ2VfbWV0YWAvYHJlYWRfYnVja2V0YCB0byB2YWxpZGF0ZSB0aGUgYnJpZGdlCmFuZCBidWNrZXQgZXhpc3QuCgoqKlRoaXMgYWx3YXlzIGZhaWxzIHdpdGggYENvbnRyYWN0RXJyb3I6Ok1pc3NpbmdPcmFjbGVQcmljZWAgcmlnaHQKbm93LioqIFRoZXJlIGlzIG5vIG9yYWNsZS9SZWZsZWN0b3IgaW50ZWdyYXRpb24gY29uZmlndXJlZAphbnl3aGVyZSBpbiB0aGlzIHJlcG9zaXRvcnkgb3IgY29udHJhY3Qg4oCUIG5vIGNvbnRyYWN0IGFkZHJlc3MsIG5vCmZlZWQgaWRlbnRpZmllciwgbm8gY3VycmVuY3kgbWFwcGluZywgYW5kIG5vIGRvY3VtZW50ZWQgZnJlc2huZXNzCnBvbGljeSBleGlzdCB0byBmZXRjaCBhIHJlYWwgcHJpY2UgZnJvbSAodmVyaWZpZWQ6IHNlYXJjaGVkCmBSRUFETUUubWRgLCBgUElUQ0hfREVDSy5tZGAsIGBTVUJNSVNTSU9OLm1kYCwKYHBhY2thZ2VzL3NoYXJlZC8qLnRzYCwgZXZlcnkgYC5lbnYuZXhhbXBsZWAsIGFuZCBgQ2FyZ28ubG9ja2Ag4oCUCiJSZWZsZWN0b3IiIG9ubHkgYXBwZWFycyBpbiBwaXRjaC1kZWNrIHByb3NlLCBuZXZlciBhcyBhCmNvbmZpZ3VyYXRpb24gdmFsdWUpLiBJbnZlbnRpbmcgb25lIHdhcyBleHBsaWNpdGx5IG91dCBvZiBzY29wZQpmb3IgdGhpcyB0YXNrLCBhbmQgdGhpcyBmdW5jdGlvbiBmYWlscyBjbG9zZWQgcmF0aGVyIHRoYW4KZmFicmljYXRpbmcgYSBwcmljZS4KCldoYXQgKmlzKiBmdWxseSBpbXBsZW1lbnRlZCBhbmQgdGVzdGVkOiBbYGNvbnZlcnRfdXNkY190b19sb2NhbGBdLAp0aGUgcHJpdmF0ZSwgcHVyZSBmdW5jdGlvbiB0aGF0IHZhbGlkYXRlcyBhIHByaWNlIHJlYWRpbmcKAAAAC3F1b3RlX2xvY2FsAAAAAAIAAAAAAAAACWJyaWRnZV9pZAAAAAAAAAYAAAAAAAAACWJ1Y2tldF9pZAAAAAAAAAQAAAABAAAD6QAAB9AAAAAKTG9jYWxRdW90ZQAAAAAH0AAAAA1Db250cmFjdEVycm9yAAAA",
        "AAAAAAAABABSdW5zIGV4YWN0bHkgb25jZSwgYXQgZGVwbG95bWVudCAoZW5mb3JjZWQgYnkgdGhlIFNvcm9iYW4gaG9zdCwgbm90CmJ5IHRoaXMgZnVuY3Rpb24pLiBTdG9yZXMgdGhlIGdpdmVuIGFkZHJlc3MgYXMgdGhlIGNvbnRyYWN0J3Mgb25lCmFuZCBvbmx5IHBlcm1pdHRlZCBwYXltZW50IHRva2VuIGZvciBldmVyeSBmdXR1cmUgYnJpZGdlL2J1Y2tldC4KClRoZXJlIGlzIGRlbGliZXJhdGVseSBubyBhZG1pbmlzdHJhdG9yL293bmVyIGNvbmNlcHQgaGVyZSwgYW5kIG5vCnRva2VuIHRyYW5zZmVyIGhhcHBlbnMgaW4gdGhpcyBjYWxsIOKAlCBzZWUgdGhlIG1vZHVsZS1sZXZlbAphY2NvdW50aW5nIG5vdGVzIGFib3ZlIGFuZCB0aGUgdGFzayBzY29wZSB0aGlzIGZvdW5kYXRpb24gd2FzIGJ1aWx0CnVuZGVyLgoKT24gYWRkcmVzcyB2YWxpZGF0aW9uOiBTb3JvYmFuJ3MgdHlwZSBzeXN0ZW0gYWxyZWFkeSBndWFyYW50ZWVzCmB1c2RjX3Rva2VuYCBpcyBhIHdlbGwtZm9ybWVkIGBBZGRyZXNzYCBieSB0aGUgdGltZSBpdCByZWFjaGVzIHRoaXMKZnVuY3Rpb24gKHRoZSBob3N0IHJlamVjdHMgbWFsZm9ybWVkIFhEUiBiZWZvcmUgaW52b2NhdGlvbikuIFRoZXJlCmlzIG5vIFNESy1sZXZlbCAiaXMgdGhpcyByZWFsbHkgYSBTQUMiIGNoZWNrIGF2YWlsYWJsZSB3aXRob3V0IGEKY3Jvc3MtY29udHJhY3QgY2FsbCBpbnRvIHRoZSB0b2tlbiBjb250cmFjdCBpdHNlbGYgKGUuZy4gaW52b2tpbmcKYGRlY2ltYWxzKClgKSwgYW5kIHRoaXMgZm91bmRhdGlvbiBpbnRlbnRpb25hbGx5IG1ha2VzIG5vIHN1Y2ggY2FsbArigJQgdGhlIGZpcnN0IHJlYWwgdG9rZW4gaW50ZXJhY3Rpb24gYmVsb25ncyB0byB3aGljaGV2ZXIgZnV0dXJlCmZ1bmN0aW9uIGFjdHVhbGx5IG1vdmVzIGZ1bmRzIChgY3JlYXRlX2JyaWRnZWApLCBub3QgdG8gdGhlCmNvbnN0cnVjdG9yLiBUaGlzIGxpbWl0YXRpb24gaXMgZG9jdW1lbnRlZCBoZXJlIHJhdGhlciB0aGFuIHBhcGVyZWQKb3ZlciB3aXRoIGEgdmFsaWRhdGlvbiBjaGVjayB0AAAADV9fY29uc3RydWN0b3IAAAAAAAABAAAAAAAAAAp1c2RjX3Rva2VuAAAAAAATAAAAAA==",
        "AAAAAAAABABBcHByb3ZlcyBhbmQgZXhlY3V0ZXMgYSBgUGVuZGluZ2AgYFNwZW5kUmVxdWVzdGA6IHRyYW5zZmVycyBVU0RDCmZyb20gdGhlIGNvbnRyYWN0J3Mgb3duIGN1c3RvZHkgdG8gYHJlcXVlc3QuZGVzdGluYXRpb25gIGFuZCBtYXJrcwp0aGUgcmVxdWVzdCBgRXhlY3V0ZWRgLgoKUmVxdWlyZXMgYHNlbmRlcmAncyBhdXRob3JpemF0aW9uIGFuZCB0aGF0IGBzZW5kZXJgIG1hdGNoZXMgdGhlCmJyaWRnZSdzIHJlZ2lzdGVyZWQgc2VuZGVyIChgYnJpZGdlX21ldGEuc2VuZGVyYCkg4oCUIG5vdCBqdXN0IHRoYXQKYHNlbmRlcmAgYXV0aG9yaXplZCBpdHNlbGYgKHNhbWUgcmVhc29uaW5nIGFzIGBzcGVuZGAvCmByZXF1ZXN0X3NwZW5kYCdzIHJlY2lwaWVudCBjaGVjaywgbWlycm9yZWQgZm9yIHRoZSBzZW5kZXIgc2lkZSkuCgpFdmVyeSBjaGVjayBgcmVxdWVzdF9zcGVuZGAgbWFkZSBhdCBjcmVhdGlvbiB0aW1lIGlzIHJlLXJ1biBoZXJlCmFnYWluc3QgdGhlIGJ1Y2tldCdzICpjdXJyZW50KiBzdGF0ZSDigJQgYHJlcXVlc3Rfc3BlbmRgJ3Mgb3duCmNoZWNrcyB3ZXJlIG9ubHkgYSBzYW5pdHkgY2hlY2sgb24gdGhlIHJlcXVlc3QgYXMgc3VibWl0dGVkLCBub3QgYQpyZXNlcnZhdGlvbi4gVGhpcyBpcyBhbHNvIHdoYXQgcHJldmVudHMgdGhlIGRhaWx5IGxpbWl0IGZyb20gYmVpbmcKYnlwYXNzZWQgYnkgY3JlYXRpbmcgbXVsdGlwbGUgcmVxdWVzdHM6IGlmIGFuIGVhcmxpZXIgYXBwcm92YWwKYWxyZWFkeSBjb25zdW1lZCB0b2RheSdzIGRhaWx5IGJ1ZGdldCwgYSBsYXRlciByZXF1ZXN0J3MgYXBwcm92YWwKc2VlcyB0aGF0IHVwZGF0ZWQgYGRhaWx5X3NwZW50YCBhbmQgaXMgcmVqZWN0ZWQgaGVyZSwgcmVnYXJkbGVzcyBvZgp3aGV0aGVyIGl0IGxvb2tlZCBmaW5lIGJhY2sgd2hlbiBpdCB3YXMgKmNyZWF0ZWQqLgoKTmV2ZXIgdHJ1c3RzIGByZXF1ZXN0LnN0YXR1c2AgYXMgYSBncmVlbiBsaWdodCBieSBpdHNlbGYgYmV5b25kIHRoZQpgUGVuZGluZ2AgY2hlY2sg4oCUIHRoZSBmdWxsIGJ1Y2tlAAAADWFwcHJvdmVfc3BlbmQAAAAAAAADAAAAAAAAAAZzZW5kZXIAAAAAABMAAAAAAAAACWJyaWRnZV9pZAAAAAAAAAYAAAAAAAAACnJlcXVlc3RfaWQAAAAAAAYAAAABAAAD6QAAAAIAAAfQAAAADUNvbnRyYWN0RXJyb3IAAAA=",
        "AAAAAAAABABDcmVhdGVzIGEgYnJpZGdlIGFuZCBhbGwgb2YgaXRzIHNwZW5kaW5nIGJ1Y2tldHMgaW4gb25lIGNhbGwsIGFuZAplc2Nyb3dzIHRoZSBmdWxsIGFsbG9jYXRpb24gYnkgdHJhbnNmZXJyaW5nIGV4YWN0bHkgYHRvdGFsX2FsbG9jYXRlZGAKVVNEQyBmcm9tIGBzZW5kZXJgIHRvIHRoaXMgY29udHJhY3QncyBvd24gYWRkcmVzcywgdXNpbmcgdGhlCmNvbmZpZ3VyZWQgdG9rZW4ncyBzdGFuZGFyZCBTRVAtNDEgYHRyYW5zZmVyYC4KClJlcXVpcmVzIGBzZW5kZXJgJ3MgYXV0aG9yaXphdGlvbiAoYHNlbmRlci5yZXF1aXJlX2F1dGgoKWApLiBUaGUKc3Vic2VxdWVudCBgdG9rZW4udHJhbnNmZXIoc2VuZGVyLCBjb250cmFjdCwgdG90YWwpYCBjYWxsIHJlbGllcyBvbgp0aGUgdG9rZW4gY29udHJhY3QncyBvd24gaW50ZXJuYWwgYXV0aG9yaXphdGlvbiBjaGVjayBmb3IgYHNlbmRlcmAKKHN0YW5kYXJkIGZvciBhbnkgU0VQLTQxL1N0ZWxsYXIgQXNzZXQgQ29udHJhY3QgaW1wbGVtZW50YXRpb24pIOKAlAp0aGlzIGZ1bmN0aW9uIGRvZXMgbm90IG5lZWQgdG8sIGFuZCBkb2VzIG5vdCwgc2VwYXJhdGVseSByZS1jaGVjawp0aGF0IHRyYW5zZmVyJ3MgYXV0aG9yaXphdGlvbiBpdHNlbGYuCgpBbGwgdmFsaWRhdGlvbiBoYXBwZW5zICpiZWZvcmUqIHRoZSB0cmFuc2ZlciBpcyBhdHRlbXB0ZWQsIHNvIGFuCmludmFsaWQgcmVxdWVzdCBuZXZlciByZWFjaGVzIHRoZSB0b2tlbiBjb250cmFjdCBhdCBhbGwuIFRoZQp0cmFuc2ZlciBpdHNlbGYgaGFwcGVucyAqYmVmb3JlKiBhbnkgc3RvcmFnZSB3cml0ZSwgc28gdGhhdCBpZiBpdApmYWlscyAoZS5nLiBpbnN1ZmZpY2llbnQgYmFsYW5jZSDigJQgdGhlIHRva2VuIGNvbnRyYWN0IHBhbmljcyByYXRoZXIKdGhhbiByZXR1cm5pbmcgYW4gZXJyb3IgZm9yIHRoYXQgY2FzZSwgcGVyIHRoZSBTRVAtNDEgaW50ZXJmYWNlKSwKbm90aGluZyBoYXMgYmVlbiB3cml0dGVuIHlldC4gRWl0aGVyIHdheSwgU29yb2JhbidzIGV4ZWN1dGlvbiBtb2RlbApyb2xscyBiYWNrAAAADWNyZWF0ZV9icmlkZ2UAAAAAAAADAAAAAAAAAAZzZW5kZXIAAAAAABMAAAAAAAAACXJlY2lwaWVudAAAAAAAABMAAAAAAAAAB2J1Y2tldHMAAAAD6gAAB9AAAAALQnVja2V0SW5wdXQAAAAAAQAAA+kAAAAGAAAH0AAAAA1Db250cmFjdEVycm9yAAAA",
        "AAAAAAAAA+lDcmVhdGVzIGEgYFBlbmRpbmdgIGBTcGVuZFJlcXVlc3RgIGFnYWluc3QgYW4gYEFwcHJvdmFsUmVxdWlyZWRgCmJ1Y2tldC4gKipOZXZlciB0cmFuc2ZlcnMgdG9rZW5zIG9yIGNoYW5nZXMgYHNwZW50X3RvdGFsYC8KYHJlbWFpbmluZ2AvYGRhaWx5X3NwZW50YCoqIOKAlCB0aG9zZSBvbmx5IGNoYW5nZSB3aGVuIHRoZSBzZW5kZXIKbGF0ZXIgY2FsbHMgYGFwcHJvdmVfc3BlbmRgLgoKVmFsaWRhdGVzIGRlc3RpbmF0aW9uLCBhbW91bnQsIGV4cGlyeSwgYW5kIHJlbWFpbmluZyBhbGxvY2F0aW9uCmFnYWluc3QgdGhlIGJ1Y2tldCdzICpjdXJyZW50KiBzdGF0ZSwgYW5kIHJ1bnMgdGhlIHNhbWUgZGFpbHktbGltaXQKY2hlY2sgYHNwZW5kYC9gYXBwcm92ZV9zcGVuZGAgdXNlIOKAlCBidXQgb25seSBhcyBhIGZhaWwtZmFzdCBzYW5pdHkKY2hlY2sgb24gdGhlIHJlcXVlc3QgYXMgc3VibWl0dGVkLiBJdCBpcyAqKm5vdCoqIHRoZSBhdXRob3JpdGF0aXZlCmdhdGU6IG5vdGhpbmcgaGVyZSBpcyByZXNlcnZlZCBvciBwZXJzaXN0ZWQsIHNvIGNyZWF0aW5nIHNldmVyYWwKcGVuZGluZyByZXF1ZXN0cyBjYW4gbmV2ZXIgYnkgaXRzZWxmIGV4Y2VlZCB0aGUgZGFpbHkgbGltaXQgb3IgdGhlCnJlbWFpbmluZyBhbGxvY2F0aW9uLiBUaGUgYXV0aG9yaXRhdGl2ZSBjaGVjayBoYXBwZW5zIGFnYWluLCBhZ2FpbnN0CndoYXRldmVyIHRoZSBidWNrZXQncyBzdGF0ZSBpcyAqYXQgdGhhdCBtb21lbnQqLCBpbnNpZGUKYGFwcHJvdmVfc3BlbmRgIOKAlCB3aGljaCBpcyB3aGF0IGFjdHVhbGx5IHByZXZlbnRzIHRoZSBsaW1pdCBmcm9tCmJlaW5nIGJ5cGFzc2VkIGJ5IHN0YWNraW5nIHVwIHJlcXVlc3RzIChzZWUgaXRzIGRvYyBjb21tZW50KS4KClJlcXVpcmVzIGByZWNpcGllbnRgJ3MgYXV0aG9yaXphdGlvbiBhbmQgdGhhdCBgcmVjaXBpZW50YCBtYXRjaGVzCnRoZSBicmlkZ2UncyByZWdpc3RlcmVkIHJlY2lwaWVudCAoc2FtZSBwYXR0ZXJuIGFzIGBzcGVuZGApLgAAAAAAAA1yZXF1ZXN0X3NwZW5kAAAAAAAABgAAAAAAAAAJcmVjaXBpZW50AAAAAAAAEwAAAAAAAAAJYnJpZGdlX2lkAAAAAAAABgAAAAAAAAAJYnVja2V0X2lkAAAAAAAABAAAAAAAAAALZGVzdGluYXRpb24AAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAARtZW1vAAAAEAAAAAEAAAPpAAAABgAAB9AAAAANQ29udHJhY3RFcnJvcgAAAA==",
        "AAAAAAAAAkRSZXBsYWNlcyBhIGBNZXJjaGFudExvY2tlZGAgYnVja2V0J3MgYG1lcmNoYW50X2FsbG93bGlzdGAgd2l0aApgbWVyY2hhbnRzYCBpbiBmdWxsIChub3QgYW4gaW5jcmVtZW50YWwgYWRkKSDigJQgc2ltcGxlc3Qgc2VtYW50aWNzCmZvciAiY29uZmlndXJlIHBlcm1pdHRlZCBtZXJjaGFudHMiLCBhbmQgbGV0cyBkdXBsaWNhdGUvc2l6ZQp2YWxpZGF0aW9uIHJ1biBhZ2FpbnN0IGV4YWN0bHkgd2hhdCdzIGJlaW5nIHNldCByYXRoZXIgdGhhbiBhZ2FpbnN0CmEgbWVyZ2Ugd2l0aCB3aGF0ZXZlciB3YXMgdGhlcmUgYmVmb3JlLgoKUmVxdWlyZXMgYHJlY2lwaWVudGAncyBhdXRob3JpemF0aW9uIGFuZCB0aGF0IGByZWNpcGllbnRgIG1hdGNoZXMKdGhlIGJyaWRnZSdzIHJlZ2lzdGVyZWQgcmVjaXBpZW50IChzYW1lIHBhdHRlcm4gYXMgYHNwZW5kYCkuCgpUaGUgYWxsb3dsaXN0IGlzIGFscmVhZHkgaW5zcGVjdGFibGUgdmlhIGBnZXRfYnJpZGdlYCAoYEJ1Y2tldGAncwpgbWVyY2hhbnRfYWxsb3dsaXN0YCBmaWVsZCBpcyBwdWJsaWMpIOKAlCBubyBzZXBhcmF0ZSBnZXR0ZXIgd2FzCmFkZGVkIGZvciB0aGlzIHRhc2suAAAADXNldF9hbGxvd2xpc3QAAAAAAAAEAAAAAAAAAAlyZWNpcGllbnQAAAAAAAATAAAAAAAAAAlicmlkZ2VfaWQAAAAAAAAGAAAAAAAAAAlidWNrZXRfaWQAAAAAAAAEAAAAAAAAAAltZXJjaGFudHMAAAAAAAPqAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAANQ29udHJhY3RFcnJvcgAAAA==",
        "AAAAAgAAACJIb3cgYSBidWNrZXQncyBmdW5kcyBtYXkgYmUgc3BlbnQuAAAAAAAAAAAABFJ1bGUAAAADAAAAAAAAAE1TcGVuZGFibGUgdG8gYW55IGRlc3RpbmF0aW9uLCBubyByZXN0cmljdGlvbnMgYmV5b25kIHRoZSBidWNrZXQncyBvd24gbGltaXRzLgAAAAAAAARGcmVlAAAAAAAAAERTcGVuZGFibGUgb25seSB0byBkZXN0aW5hdGlvbnMgb24gdGhlIGJ1Y2tldCdzIGBtZXJjaGFudF9hbGxvd2xpc3RgLgAAAA5NZXJjaGFudExvY2tlZAAAAAAAAAAAAE5FdmVyeSBzcGVuZCBtdXN0IGdvIHRocm91Z2ggYSBgU3BlbmRSZXF1ZXN0YCBhbmQgYmUgYXBwcm92ZWQgYmVmb3JlIGV4ZWN1dGluZy4AAAAAABBBcHByb3ZhbFJlcXVpcmVk",
        "AAAAAQAAAKlUaGUgcHVibGljLCBhc3NlbWJsZWQgdmlldyBvZiBhIGJyaWRnZTogaXRzIG1ldGFkYXRhIHBsdXMgZXZlcnkgb25lIG9mCml0cyBidWNrZXRzLiBUaGlzIGlzIHdoYXQgYSByZWFkLW9ubHkgYGdldF9icmlkZ2VgIChub3QgeWV0IGltcGxlbWVudGVkKQp3b3VsZCByZXR1cm4gdG8gYSBjYWxsZXIuAAAAAAAAAAAAAAZCcmlkZ2UAAAAAAAIAAAAAAAAAB2J1Y2tldHMAAAAD6gAAB9AAAAAGQnVja2V0AAAAAAAAAAAABG1ldGEAAAfQAAAACkJyaWRnZU1ldGEAAA==",
        "AAAAAQAAAOJBIGJ1Y2tldCdzIHBlcnNpc3RlZCBhY2NvdW50aW5nIHN0YXRlLgoKSW52YXJpYW50IGV2ZXJ5IGZ1dHVyZSBtdXRhdGluZyBmdW5jdGlvbiBtdXN0IHByZXNlcnZlOgpgYWxsb2NhdGVkID09IHJlbWFpbmluZyArIHNwZW50X3RvdGFsICsgcmVjbGFpbWVkX3RvdGFsYC4KU2VlIHRoZSBtb2R1bGUtbGV2ZWwgYWNjb3VudGluZyBub3RlcyBpbiBgbGliLnJzYCBmb3IgdGhlIGZ1bGwgcnVsZSBzZXQuAAAAAAAAAAAABkJ1Y2tldAAAAAAADwAAAENUaGUgYnVja2V0J3Mgb3JpZ2luYWwgYWxsb2NhdGlvbi4gRml4ZWQgYXQgY3JlYXRpb247IG5ldmVyIGNoYW5nZXMuAAAAAAlhbGxvY2F0ZWQAAAAAAAALAAAA3FRoaXMgYnVja2V0J3MgcG9zaXRpb24gd2l0aGluIGl0cyBwYXJlbnQgYnJpZGdlIChzZWUgYHN0b3JhZ2U6OkRhdGFLZXk6OkJ1Y2tldGApLgpUaGUgb3duaW5nIGJyaWRnZSdzIGlkIGlzIG5vdCBkdXBsaWNhdGVkIGhlcmUg4oCUIGl0IGlzIGFsd2F5cyBrbm93bgpmcm9tIGNvbnRleHQgKHRoZSBgQnJpZGdlTWV0YWAvYEJyaWRnZWAgdGhpcyBidWNrZXQgaXMgcmVhZCB0aHJvdWdoKS4AAAAJYnVja2V0X2lkAAAAAAAABAAAAAAAAAAIY2F0ZWdvcnkAAAAQAAAAI2BOb25lYCBtZWFucyBubyBkYWlseSBzcGVuZGluZyBjYXAuAAAAAAtkYWlseV9saW1pdAAAAAPoAAAACwAAAHhBbW91bnQgc3BlbnQgd2l0aGluIHRoZSBjdXJyZW50IGRhaWx5IHdpbmRvdyAoYGRhaWx5X3dpbmRvd19zdGFydGApLgpSZXNldHMgdG8gMCB3aGVuZXZlciBhIHNwZW5kIGxhbmRzIGluIGEgbmV3IHdpbmRvdy4AAAALZGFpbHlfc3BlbnQAAAAACwAAAD9MZWRnZXIgdGltZXN0YW1wIG1hcmtpbmcgdGhlIHN0YXJ0IG9mIHRoZSBjdXJyZW50IGRhaWx5IHdpbmRvdy4AAAAAEmRhaWx5X3dpbmRvd19zdGFydAAAAAAABgAAACZgTm9uZWAgbWVhbnMgdGhlIGJ1Y2tldCBuZXZlciBleHBpcmVzLgAAAAAABmV4cGlyeQAAAAAD6AAAAAYAAAAAAAAADmxvY2FsX2N1cnJlbmN5AAAAAAAQAAAAyEFkZHJlc3NlcyB0aGlzIGJ1Y2tldCBtYXkgcGF5IG91dCB0by4gT25seSBtZWFuaW5nZnVsIHdoZW4KYHJ1bGUgPT0gUnVsZTo6TWVyY2hhbnRMb2NrZWRgOyBlbXB0eSBmb3IgYEZyZWVgIGFuZCBgQXBwcm92YWxSZXF1aXJlZGAKYnVja2V0cyAod2hpY2ggZG9uJ3QgcmVzdHJpY3QgYnkgZGVzdGluYXRpb24gYXQgdGhlIGFsbG93bGlzdCBsZXZlbCkuAAAAEm1lcmNoYW50X2FsbG93bGlzdAAAAAAD6gAAABMAAAAAAAAABG5hbWUAAAAQAAAASU9uY2UgdHJ1ZSwgdGhlIGJ1Y2tldCBpcyBmdWxseSByZWNsYWltZWQgYW5kIGNhbiBubyBsb25nZXIgYmUgc3BlbnQgZnJvbS4AAAAAAAAJcmVjbGFpbWVkAAAAAAAAAQAAADVDdW11bGF0aXZlIGFtb3VudCByZWNsYWltZWQgYmFjayB0byB0aGUgc2VuZGVyLCBldmVyLgAAAAAAAA9yZWNsYWltZWRfdG90YWwAAAAACwAAAFdGdW5kcyBzdGlsbCBhdmFpbGFibGUgdG8gc3BlbmQgb3IgcmVjbGFpbTogYGFsbG9jYXRlZCAtIHNwZW50X3RvdGFsIC0gcmVjbGFpbWVkX3RvdGFsYC4AAAAACXJlbWFpbmluZwAAAAAAAAsAAAAAAAAABHJ1bGUAAAfQAAAABFJ1bGUAAAA+Q3VtdWxhdGl2ZSBhbW91bnQgc3VjY2Vzc2Z1bGx5IHNwZW50IG91dCBvZiB0aGlzIGJ1Y2tldCwgZXZlci4AAAAAAAtzcGVudF90b3RhbAAAAAAL",
        "AAAAAQAAAEJBIGJyaWRnZSdzIGlkZW50aXR5IGFuZCBjb25maWd1cmF0aW9uLCBpbmRlcGVuZGVudCBvZiBpdHMgYnVja2V0cy4AAAAAAAAAAAAKQnJpZGdlTWV0YQAAAAAABgAAAAAAAAAJYnJpZGdlX2lkAAAAAAAABgAAAINOdW1iZXIgb2YgYnVja2V0cyB1bmRlciB0aGlzIGJyaWRnZSwgaS5lLiB0aGUgdmFsaWQgcmFuZ2Ugb2YKYHN0b3JhZ2U6OkRhdGFLZXk6OkJ1Y2tldChicmlkZ2VfaWQsIF8pYCBpbmRpY2VzIGlzIGAwLi5idWNrZXRfY291bnRgLgAAAAAMYnVja2V0X2NvdW50AAAABAAAAAAAAAAKY3JlYXRlZF9hdAAAAAAABgAAAAAAAAAJcmVjaXBpZW50AAAAAAAAEwAAAAAAAAAGc2VuZGVyAAAAAAATAAAAiFRoZSBVU0RDIFNBQyBhZGRyZXNzIHRoYXQgd2FzIGNvbmZpZ3VyZWQgZm9yIHRoaXMgY29udHJhY3QgaW5zdGFuY2UKYXQgdGhlIHRpbWUgdGhpcyBicmlkZ2Ugd2FzIGNyZWF0ZWQgKHNlZSBgc3RvcmFnZTo6Z2V0X3VzZGNfdG9rZW5gKS4AAAAFdG9rZW4AAAAAAAAT",
        "AAAAAQAAAhJBIGRpc3BsYXktb25seSBsb2NhbC1jdXJyZW5jeSBxdW90ZSBmb3IgYSBidWNrZXQncyByZW1haW5pbmcgVVNEQy4KCioqTm90IGEgcHJpY2UgZ3VhcmFudGVlIGFuZCBub3QgYSBwYXltZW50LioqIGBxdW90ZV9sb2NhbGAgKHNlZQpgbGliLnJzYCkgbmV2ZXIgYXV0aG9yaXplcyBvciBleGVjdXRlcyBhIHRyYW5zZmVyIGFuZCBuZXZlciBtdXRhdGVzCmJyaWRnZS9idWNrZXQgc3RhdGUg4oCUIHRoaXMgdHlwZSBvbmx5IGNhcnJpZXMgYSBjb252ZXJzaW9uIHJlc3VsdCBiYWNrCnRvIHRoZSBjYWxsZXIuCgpObyByZWFsIG9yYWNsZSBpbnRlZ3JhdGlvbiBleGlzdHMgaW4gdGhpcyBjb250cmFjdCB5ZXQgKHNlZSB0aGlzCnRhc2sncyBmaW5hbCByZXBvcnQgZm9yIGV4YWN0bHkgd2hhdCdzIG1pc3NpbmcpLCBzbyBub3RoaW5nIGNhbgpjb25zdHJ1Y3QgYSByZWFsIGBMb2NhbFF1b3RlYCB0b2RheTsgdGhpcyB0eXBlIGRvY3VtZW50cyB0aGUgc2hhcGUgYQpmdXR1cmUsIHdpcmVkLWluIGBxdW90ZV9sb2NhbGAgd291bGQgcmV0dXJuLgAAAAAAAAAAAApMb2NhbFF1b3RlAAAAAAAHAAAAAAAAAAlicmlkZ2VfaWQAAAAAAAAGAAAAAAAAAAlidWNrZXRfaWQAAAAAAAAEAAAAqGB1c2RjX2Ftb3VudGAgY29udmVydGVkIHRvIGBsb2NhbF9jdXJyZW5jeWAsIGluIHRoYXQgY3VycmVuY3kncwpzbWFsbGVzdCB1bml0LCBwZXIgd2hhdGV2ZXIgY29udmVyc2lvbiBjb252ZW50aW9uIHRoZSBvcmFjbGUKaW50ZWdyYXRpb24gdGhhdCBwcm9kdWNlZCBpdCBhY3R1YWxseSB1c2VkLgAAAAxsb2NhbF9hbW91bnQAAAALAAAAAAAAAA5sb2NhbF9jdXJyZW5jeQAAAAAAEAAAADZUaGUgcmF3IG9yYWNsZSBwcmljZSByZWFkaW5nIHVzZWQgZm9yIHRoaXMgY29udmVyc2lvbi4AAAAAAAVwcmljZQAAAAAAAAsAAAA1VGhlIGxlZGdlciB0aW1lc3RhbXAgdGhlIG9yYWNsZSByZXBvcnRlZCBmb3IgYHByaWNlYC4AAAAAAAAPcHJpY2VfdGltZXN0YW1wAAAAAAYAAABoVGhlIFVTREMgYW1vdW50IGJlaW5nIHF1b3RlZCwgaW4gdGhlIGNvbmZpZ3VyZWQgdG9rZW4ncyBvd24gYmFzZQp1bml0cyAoc2VlIGBUb2tlbkludGVyZmFjZTo6ZGVjaW1hbHNgKS4AAAALdXNkY19hbW91bnQAAAAACw==",
        "AAAAAQAAALhDYWxsZXItc3VwcGxpZWQgYnVja2V0IGNvbmZpZ3VyYXRpb24sIGFzIGdpdmVuIHRvIHRoZSAobm90IHlldAppbXBsZW1lbnRlZCkgYGNyZWF0ZV9icmlkZ2VgIGZ1bmN0aW9uLiBEaXN0aW5jdCBmcm9tIGBCdWNrZXRgLCB3aGljaCBpcwp0aGUgYnVja2V0J3MgcGVyc2lzdGVkLCBtdXRhYmxlIGFjY291bnRpbmcgc3RhdGUuAAAAAAAAAAtCdWNrZXRJbnB1dAAAAAAHAAAAflRoZSBidWNrZXQncyB0b3RhbCBhbGxvY2F0aW9uLiBNdXN0IGJlIGEgcG9zaXRpdmUgYW1vdW50IG9mIHRoZQpjb25maWd1cmVkIFVTREMgdG9rZW47IHZhbGlkYXRlZCBieSBgY3JlYXRlX2JyaWRnZWAsIG5vdCBoZXJlLgAAAAAAA2NhcAAAAAALAAAAAAAAAAhjYXRlZ29yeQAAABAAAAAjYE5vbmVgIG1lYW5zIG5vIGRhaWx5IHNwZW5kaW5nIGNhcC4AAAAAC2RhaWx5X2xpbWl0AAAAA+gAAAALAAAAa0xlZGdlciB0aW1lc3RhbXAgYWZ0ZXIgd2hpY2ggdGhlIGJ1Y2tldCBjYW4gbm8gbG9uZ2VyIGJlIHNwZW50IGZyb20uCmBOb25lYCBtZWFucyB0aGUgYnVja2V0IG5ldmVyIGV4cGlyZXMuAAAAAAZleHBpcnkAAAAAA+gAAAAGAAAAg0lTTy00MjE3LXN0eWxlIGN1cnJlbmN5IGNvZGUgdXNlZCBmb3IgYHF1b3RlX2xvY2FsYCBkaXNwbGF5L0ZYCnB1cnBvc2VzIG9ubHk7IHRoZSBidWNrZXQgaXMgYWx3YXlzIGRlbm9taW5hdGVkIGFuZCBzZXR0bGVkIGluIFVTREMuAAAAAA5sb2NhbF9jdXJyZW5jeQAAAAAAEAAAAAAAAAAEbmFtZQAAABAAAAAAAAAABHJ1bGUAAAfQAAAABFJ1bGU=",
        "AAAABAAAAAAAAAAAAAAADUNvbnRyYWN0RXJyb3IAAAAAAAAVAAAAQFRoZSBjYWxsZXIgaXMgbm90IGF1dGhvcml6ZWQgdG8gcGVyZm9ybSB0aGUgcmVxdWVzdGVkIG9wZXJhdGlvbi4AAAAMVW5hdXRob3JpemVkAAAAAQAAAExBIHN1cHBsaWVkIGFtb3VudCBpcyB6ZXJvLCBuZWdhdGl2ZSwgb3Igb3RoZXJ3aXNlIGludmFsaWQgZm9yIHRoZSBvcGVyYXRpb24uAAAADUludmFsaWRBbW91bnQAAAAAAAACAAAAP1RoZSBzdXBwbGllZCB0b2tlbiBpcyBub3QgdGhlIGNvbnRyYWN0J3MgY29uZmlndXJlZCBVU0RDIHRva2VuLgAAAAAQVW5zdXBwb3J0ZWRUb2tlbgAAAAMAAAAyQSBidWNrZXQgaW5wdXQgb3IgY29uZmlndXJhdGlvbiBmYWlsZWQgdmFsaWRhdGlvbi4AAAAAABNJbnZhbGlkQnVja2V0Q29uZmlnAAAAAAQAAAApTm8gYnJpZGdlIGV4aXN0cyBmb3IgdGhlIGdpdmVuIGJyaWRnZSBpZC4AAAAAAAAOQnJpZGdlTm90Rm91bmQAAAAAAAUAAAA7Tm8gYnVja2V0IGV4aXN0cyBmb3IgdGhlIGdpdmVuIChicmlkZ2UgaWQsIGJ1Y2tldCBpZCkgcGFpci4AAAAADkJ1Y2tldE5vdEZvdW5kAAAAAAAGAAAAQ05vIHNwZW5kIHJlcXVlc3QgZXhpc3RzIGZvciB0aGUgZ2l2ZW4gKGJyaWRnZSBpZCwgcmVxdWVzdCBpZCkgcGFpci4AAAAAD1JlcXVlc3ROb3RGb3VuZAAAAAAHAAAASlRoZSBzcGVuZCByZXF1ZXN0IGhhcyBhbHJlYWR5IGJlZW4gZXhlY3V0ZWQgYW5kIGNhbm5vdCBiZSBwcm9jZXNzZWQgYWdhaW4uAAAAAAAXUmVxdWVzdEFscmVhZHlQcm9jZXNzZWQAAAAACAAAAFBUaGUgYnVja2V0IGRvZXMgbm90IGhhdmUgZW5vdWdoIHJlbWFpbmluZyBiYWxhbmNlIHRvIGNvdmVyIHRoZSByZXF1ZXN0ZWQgYW1vdW50LgAAABNJbnN1ZmZpY2llbnRCYWxhbmNlAAAAAAkAAABEVGhlIHNwZW5kIHdvdWxkIGV4Y2VlZCB0aGUgYnVja2V0J3MgY29uZmlndXJlZCBkYWlseSBzcGVuZGluZyBsaW1pdC4AAAAVRXhjZWVkZWRTcGVuZGluZ0xpbWl0AAAAAAAACgAAAClUaGUgYnVja2V0J3MgZXhwaXJ5IHRpbWVzdGFtcCBoYXMgcGFzc2VkLgAAAAAAAA1CdWNrZXRFeHBpcmVkAAAAAAAACwAAAEZUaGUgYnVja2V0IGhhcyBhbHJlYWR5IGJlZW4gcmVjbGFpbWVkIGFuZCBjYW4gbm8gbG9uZ2VyIGJlIHNwZW50IGZyb20uAAAAAAAPQnVja2V0UmVjbGFpbWVkAAAAAAwAAAA6VGhlIGRlc3RpbmF0aW9uIGlzIG5vdCBvbiB0aGUgYnVja2V0J3MgbWVyY2hhbnQgYWxsb3dsaXN0LgAAAAAAD0ludmFsaWRNZXJjaGFudAAAAAANAAAAVUEgc3RyaW5nIGlucHV0IChuYW1lLCBjYXRlZ29yeSwgY3VycmVuY3kgY29kZSwgbWVtbywgLi4uKSBleGNlZWRzIGl0cyBtYXhpbXVtIGxlbmd0aC4AAAAAAAAMSW5wdXRUb29Mb25nAAAADgAAADpObyBvcmFjbGUgcHJpY2UgaXMgYXZhaWxhYmxlIGZvciB0aGUgcmVxdWVzdGVkIGNvbnZlcnNpb24uAAAAAAASTWlzc2luZ09yYWNsZVByaWNlAAAAAAAPAAAATFRoZSBhdmFpbGFibGUgb3JhY2xlIHByaWNlIGlzIG9sZGVyIHRoYW4gdGhlIGNvbnRyYWN0J3Mgc3RhbGVuZXNzIHRvbGVyYW5jZS4AAAAQU3RhbGVPcmFjbGVQcmljZQAAABAAAAAqQSBjaGVja2VkIGFyaXRobWV0aWMgb3BlcmF0aW9uIG92ZXJmbG93ZWQuAAAAAAASQXJpdGhtZXRpY092ZXJmbG93AAAAAAARAAAAV0NvbnRyYWN0IHN0b3JhZ2UgaXMgbWlzc2luZyByZXF1aXJlZCBjb25maWd1cmF0aW9uIChlLmcuIHRoZSBVU0RDIHRva2VuIHdhcyBuZXZlciBzZXQpLgAAAAAMU3RvcmFnZUVycm9yAAAAEgAAALRUaGUgc3VwcGxpZWQgcmVjaXBpZW50IGFkZHJlc3MgaXMgbm90IGFjY2VwdGFibGUgKGUuZy4gaXQgaXMgdGhlCmNvbnRyYWN0J3Mgb3duIGFkZHJlc3MpLiBBZGRlZCBpbiB0aGUgYGNyZWF0ZV9icmlkZ2VgIHRhc2s7IG5vCmV4aXN0aW5nIHZhcmlhbnQgZml0IGEgYnJpZGdlLWxldmVsIHJlY2lwaWVudCBjaGVjay4AAAAQSW52YWxpZFJlY2lwaWVudAAAABMAAADHQW4gb3JhY2xlIHJlc3BvbmRlZCwgYnV0IHdpdGggYSBwcmljZSB0aGF0IGlzIG5vdCB1c2FibGUgKHplcm8gb3IKbmVnYXRpdmUpIOKAlCBkaXN0aW5jdCBmcm9tIGBNaXNzaW5nT3JhY2xlUHJpY2VgIChubyBkYXRhIGF0IGFsbCkgYW5kCmBTdGFsZU9yYWNsZVByaWNlYCAob2xkIGRhdGEpLiBBZGRlZCBpbiB0aGUgYHF1b3RlX2xvY2FsYCB0YXNrLgAAAAASSW52YWxpZE9yYWNsZVByaWNlAAAAAAAUAAAA1kEgYHJlY2xhaW1gIGF0dGVtcHQgd2FzIG1hZGUgYmVmb3JlIHRoZSBidWNrZXQncyBleHBpcnkg4oCUIHRoZQppbnZlcnNlIGNvbmRpdGlvbiBvZiBgQnVja2V0RXhwaXJlZGAsIHdoaWNoIGlzIHdoeSBpdCBuZWVkZWQgaXRzCm93biB2YXJpYW50IHJhdGhlciB0aGFuIG92ZXJsb2FkaW5nIHRoYXQgb25lIGluIHJldmVyc2UuIEFkZGVkIGluCnRoZSBgcmVjbGFpbWAgdGFzay4AAAAAABNCdWNrZXROb3RZZXRFeHBpcmVkAAAAABU=" ]),
      options
    )
  }
  public readonly fromJSON = {
    spend: this.txFromJSON<Result<void>>,
        reclaim: this.txFromJSON<Result<void>>,
        get_bridge: this.txFromJSON<Result<Bridge>>,
        usdc_token: this.txFromJSON<Result<string>>,
        quote_local: this.txFromJSON<Result<LocalQuote>>,
        approve_spend: this.txFromJSON<Result<void>>,
        create_bridge: this.txFromJSON<Result<u64>>,
        request_spend: this.txFromJSON<Result<u64>>,
        set_allowlist: this.txFromJSON<Result<void>>
  }
}