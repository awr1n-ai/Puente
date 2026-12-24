// Single source of truth for Puente's contract + API types.
//
// Owned by Aryan — changes here require his approval (see repo README,
// "Folder ownership"). Never redefine these types inside /web or /server;
// import from "@puente/shared" instead.
//
// These mirror the PurposeVault contract actually deployed on Stellar Testnet
// (`CBMB2OCW…OS76`) and the `/api/contract` endpoints that wrap it. They are
// derived from the contract's on-chain spec, not from intentions.
//
// MONEY IS ALWAYS A DECIMAL STRING. The contract stores i128 counts of USDC
// base units (7 decimals). Amounts cross this API as decimal strings ("10",
// "0.5") and are converted with BigInt. A JavaScript `number` cannot represent
// either side faithfully, so it is never used for an amount.

// ---- Contract core types (mirror PurposeVault Soroban contract) ----

/** How a bucket's funds may be spent. Mirrors the contract's `Rule` enum. */
export type Rule = "Free" | "MerchantLocked" | "ApprovalRequired";

/** Caller-supplied bucket configuration, as accepted by `create_bridge`. */
export interface BucketInput {
  /** Bucket name. Max 64 bytes (UTF-8), enforced by the contract. */
  name: string;
  /** Max 32 bytes. */
  category: string;
  /** Decimal USDC string, e.g. "25" or "10.5". Must be > 0. */
  allocated_amount: string;
  rule: Rule;
  /** Decimal USDC string, or null for no cap. `"0"` makes the bucket unspendable. */
  daily_limit: string | null;
  /** ISO date string, or null. A bucket with no expiry can NEVER be reclaimed. */
  expiry_date: string | null;
  /** ISO-4217-style code, max 8 bytes. Display only; settlement is always USDC. */
  local_currency: string | null;
  /** Only meaningful for MerchantLocked. Max 20 entries, unique. */
  merchants: string[];
}

/** A bucket's persisted on-chain accounting state, as read back from the chain. */
export interface OnChainBucket {
  bucket_id: number;
  name: string;
  category: string;
  rule: Rule;
  local_currency: string;
  merchant_allowlist: string[];
  reclaimed: boolean;
  /** Unix seconds as a string, or null when the bucket never expires. */
  expiry: string | null;
  /** Decimal USDC string, or null for no cap. */
  daily_limit: string | null;
  daily_spent: string;
  daily_window_start: string;
  // Decimal USDC strings for display.
  allocated: string;
  remaining: string;
  spent_total: string;
  reclaimed_total: string;
  /** The same figures as raw i128 base units, for exact arithmetic. */
  base_units: {
    allocated: string;
    remaining: string;
    spent_total: string;
    reclaimed_total: string;
  };
  /** `allocated === remaining + spent_total + reclaimed_total`. */
  invariant_holds: boolean;
}

export interface OnChainBridgeMeta {
  /** The contract's u64 bridge id, as a string. NOT a Supabase UUID. */
  bridge_id: string;
  bucket_count: number;
  created_at: string;
  sender: string;
  recipient: string;
  /** The USDC SAC this bridge actually escrowed against. */
  token: string;
}

export interface OnChainBridge {
  meta: OnChainBridgeMeta;
  buckets: OnChainBucket[];
}

/** Frozen wire error codes from the contract. Never renumber these. */
export type ContractErrorCode =
  1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21;

// ---- API response types (web <-> server) ----

export interface ContractInfoResponse {
  ok: true;
  network: "TESTNET";
  network_passphrase: string;
  rpc_url: string;
  contract_id: string;
  wasm_hash: string;
  usdc: { sac: string; code: string; issuer: string; decimals: number };
  usdc_token_onchain: string;
  usdc_token_matches_config: boolean;
  oracle_configured: boolean;
  quote_local_status: string;
}

export interface OnChainBridgeResponse {
  ok: true;
  source: "on-chain";
  bridge: OnChainBridge;
}

/**
 * A `quote_local` result. The deployed contract has NO oracle configured, so
 * in practice this is always the unavailable variant. Never substitute a rate.
 */
export type QuoteLocalResponse =
  | { ok: true; available: true; quote: Record<string, string | number> }
  | {
      ok: true;
      available: false;
      reason: string;
      contract_error_code: number;
      detail: string;
    };

/**
 * An unsigned transaction awaiting a wallet signature.
 *
 * `authorizing_address` is the ONLY wallet that can sign this. The connected
 * wallet must be compared against it before a signature is requested.
 *
 * `simulated_result` is a simulation prediction, not a settled outcome. A
 * build response is never evidence that anything happened on-chain.
 */
export interface BuildUnsignedResponse {
  ok: true;
  action:
    "create_bridge" | "spend" | "request_spend" | "approve_spend" | "set_allowlist" | "reclaim";
  xdr: string;
  authorizing_address: string;
  network_passphrase: string;
  contract_id: string;
  simulated_result: unknown;
  /** Present on create_bridge: total escrowed from the sender. */
  total_allocation?: string;
  total_allocation_base_units?: string;
  bucket_count?: number;
  merchant_count?: number;
  /** Non-fatal cautions, e.g. a bucket that can never be reclaimed. */
  warnings?: string[];
}

/** The real outcome of submitting a wallet-signed transaction. */
export type SubmitResponse =
  | {
      ok: true;
      submitted: true;
      status: "SUCCESS";
      hash: string;
      ledger: number | null;
      /** For create_bridge, the real on-chain bridge id. */
      return_value: string | null;
    }
  | {
      ok: true;
      submitted: true;
      status: "PENDING";
      hash: string;
      detail: string;
    }
  | {
      ok: boolean;
      submitted: boolean;
      status: string;
      hash: string | null;
      error?: unknown;
      detail?: string;
    };

export interface TransactionStatusResponse {
  ok: true;
  hash: string;
  status: "SUCCESS" | "NOT_FOUND" | "FAILED" | string;
  ledger: number | null;
  return_value: string | null;
}

/** Error envelope returned by every `/api/contract` endpoint. */
export interface ApiErrorResponse {
  ok: false;
  error: string;
  /** Present only when the CONTRACT rejected the call (HTTP 422). */
  contract_error_code?: number;
  contract_error_name?: string;
  /** Present on infrastructure failures (HTTP 502) and config errors (503). */
  detail?: string;
  code?: string;
}

// ---- Bridge id mapping ----

/**
 * Links a Supabase bridge record to its on-chain bridge.
 *
 * A Supabase UUID and a contract u64 are DIFFERENT IDENTIFIERS and are never
 * interchangeable, never cast, and never inferred from a bridge count. This
 * mapping is written only after the creating transaction is confirmed SUCCESS,
 * and the id is read from that transaction's own return value.
 */
export interface OnChainLink {
  onchain_bridge_id: string;
  onchain_tx_hash: string;
  onchain_contract_id: string;
  onchain_confirmed_ledger: number | null;
}

export interface LinkOnChainResponse {
  ok: true;
  bridge: { id: string; metadata: (Record<string, unknown> & Partial<OnChainLink>) | null };
  onchain_bridge_id: string;
  tx_hash: string;
}
