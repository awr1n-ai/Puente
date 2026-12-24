// UI-layer domain types for Puente.
//
// @puente/shared/types.ts contains only `unknown` placeholders until Aryan
// finalises the PurposeVault contract types. These types live here in the
// meantime and must be kept in sync with the backend metadata contract
// agreed with Ayush.
//
// When Aryan's contract types are ready, replace these with imports from
// @puente/shared and delete this file.

// ---- Spending rules (mirror planned contract Rule enum) ----

export type SpendingRule = "Free" | "MerchantLocked" | "ApprovalRequired";

// ---- Bucket ----

export interface Bucket {
  id: string;
  name: string;
  category: BucketCategory;
  allocated_amount: number;
  spent_amount: number;
  remaining_amount: number;
  rule: SpendingRule;
  daily_limit: number | null;
  expiry_date: string | null;
  local_currency: string | null;
  local_amount: number | null;
  merchants: string[];
}

export interface BucketInput {
  name: string;
  category: BucketCategory;
  allocated_amount: number;
  rule: SpendingRule;
  daily_limit: number | null;
  expiry_date: string | null;
  local_currency: string | null;
  merchants: string[];
}

export type BucketCategory =
  "education" | "health" | "food" | "housing" | "transport" | "utilities" | "free" | "other";

// ---- Bridge ----

export type BridgeStatus = "pending" | "active" | "completed" | "expired" | "reclaimed";

export interface Bridge {
  id: string;
  sender_address: string;
  recipient_address: string;
  recipient_name: string | null;
  destination_country: string | null;
  local_currency: string | null;
  asset_code: string;
  amount: number;
  status: BridgeStatus;
  created_at: string;
  expiry_date: string | null;
  buckets: Bucket[];
  metadata: BridgeMetadata | null;
  source_chain: string;
  destination_chain: string;
}

export interface BridgeMetadata {
  recipient_name?: string;
  destination_country?: string;
  local_currency?: string;
  expiry_date?: string;
  buckets?: BucketInput[];
  contract_id?: string;

  // ---- On-chain link (written by the backend only after the creating
  // transaction is confirmed SUCCESS). See lib/bridge/onchainId.ts.
  // The contract's u64 bridge id, as a string. NOT this record's UUID.
  onchain_bridge_id?: string;
  onchain_tx_hash?: string;
  onchain_contract_id?: string;
  onchain_confirmed_ledger?: number | null;
}

export interface CreateBridgeInput {
  sender_address: string;
  recipient_address: string;
  amount: number;
  metadata: BridgeMetadata;
}

// ---- Approval requests ----

export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface ApprovalRequest {
  id: string;
  bridge_id: string;
  bucket_id: string;
  bucket_name: string;
  sender_address: string;
  recipient_address: string;
  merchant_address: string;
  merchant_name: string | null;
  requested_amount: number;
  purpose: string | null;
  status: ApprovalStatus;
  created_at: string;
  resolved_at: string | null;
}

// ---- Escrow ----

export type EscrowStatus = "pending" | "created" | "funded" | "completed" | "disputed";

export interface EscrowMilestone {
  description: string;
  amount: number;
  receiver: string;
  completed: boolean;
}

export interface Escrow {
  id: string;
  contract_id: string | null;
  escrow_provider: string;
  payer_address: string;
  payee_address: string;
  asset_code: string;
  amount: number;
  status: EscrowStatus;
  milestones: EscrowMilestone[];
  metadata: Record<string, unknown> | null;
  created_at: string;
}

// ---- Transactions / Activity ----

export type TransactionRail = "bridge" | "gaian" | "stellar_soroban" | "direct";
export type TransactionDirection = "inbound" | "outbound";
export type TransactionStatus = "pending" | "confirmed" | "failed";

export interface Transaction {
  id: string;
  bridge_id: string | null;
  escrow_id: string | null;
  tx_hash: string | null;
  rail: TransactionRail;
  direction: TransactionDirection;
  amount: number | null;
  asset_code: string | null;
  status: TransactionStatus;
  created_at: string;
  raw_payload: Record<string, unknown> | null;
}

// ---- Gaian / Payments ----

export interface GaianQuote {
  quote_id: string;
  amount: number;
  currency: string;
  asset_code: string;
  estimated_converted_amount: number;
  expires_in_seconds: number;
}

export interface GaianOrder {
  order_id: string;
  quote_id: string | null;
  status: string;
  amount: number;
  currency: string;
  asset_code: string;
  recipient_address: string | null;
  qr_payload: string | null;
}

// ---- Wallet ----

export interface WalletState {
  connected: boolean;
  publicKey: string | null;
  network: "TESTNET" | "PUBLIC" | null;
  connecting: boolean;
  error: string | null;
}

// ---- API responses ----

export interface ApiResponse<T> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface BridgeCreateResponse {
  ok: boolean;
  bridge: RawBridgeRecord;
  transaction: Transaction | null;
  txError: unknown;
}

export interface BridgeGetResponse {
  ok: boolean;
  bridge: RawBridgeRecord;
}

export interface RawBridgeRecord {
  id: string;
  source_chain: string;
  destination_chain: string;
  sender_address: string;
  recipient_address: string;
  asset_code: string;
  amount: number;
  status: BridgeStatus;
  external_ref: string | null;
  metadata: BridgeMetadata | null;
  created_at: string;
}

// ---- Local currency display ----

export interface LocalCurrencyDisplay {
  code: string;
  amount: number;
  rate: number;
  source: "oracle" | "sandbox" | "unavailable";
  stale: boolean;
}

// ---- Countries / currencies ----

export const SUPPORTED_COUNTRIES: { code: string; name: string; currency: string }[] = [
  { code: "VN", name: "Vietnam", currency: "VND" },
  { code: "PH", name: "Philippines", currency: "PHP" },
  { code: "IN", name: "India", currency: "INR" },
  { code: "MX", name: "Mexico", currency: "MXN" },
  { code: "NG", name: "Nigeria", currency: "NGN" },
  { code: "KE", name: "Kenya", currency: "KES" },
  { code: "CO", name: "Colombia", currency: "COP" },
  { code: "BD", name: "Bangladesh", currency: "BDT" },
  { code: "PK", name: "Pakistan", currency: "PKR" },
  { code: "ID", name: "Indonesia", currency: "IDR" },
  { code: "GH", name: "Ghana", currency: "GHS" },
  { code: "ET", name: "Ethiopia", currency: "ETB" },
];

export const BUCKET_CATEGORIES: { value: BucketCategory; label: string; emoji: string }[] = [
  { value: "education", label: "Education", emoji: "📚" },
  { value: "health", label: "Health & Medicine", emoji: "💊" },
  { value: "food", label: "Food & Groceries", emoji: "🛒" },
  { value: "housing", label: "Housing & Rent", emoji: "🏠" },
  { value: "transport", label: "Transport", emoji: "🚌" },
  { value: "utilities", label: "Utilities & Bills", emoji: "💡" },
  { value: "free", label: "Free Spending", emoji: "💳" },
  { value: "other", label: "Other", emoji: "📦" },
];
