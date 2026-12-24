// Typed client for the real PurposeVault contract, via the same-origin
// /api/contract proxy (which attaches the server-side API key).
//
// Types come from @puente/shared — never redefined here.

import { api, ApiError } from "./client";
import type {
  BuildUnsignedResponse,
  BucketInput,
  ContractInfoResponse,
  LinkOnChainResponse,
  OnChainBridgeResponse,
  QuoteLocalResponse,
  SubmitResponse,
  TransactionStatusResponse,
} from "@puente/shared";

/** A rejection by the contract itself, carrying its frozen wire code. */
export class ContractError extends Error {
  constructor(
    public readonly code: number | null,
    public readonly errorName: string | null,
    message: string,
  ) {
    super(message);
    this.name = "ContractError";
  }
}

/**
 * Turn an ApiError into a ContractError when the backend reported HTTP 422,
 * which is specifically "the contract rejected this". RPC failures (502) and
 * configuration errors (503) are deliberately left as ApiError so they are
 * never mislabelled as contract rejections.
 */
function rethrow(err: unknown): never {
  if (err instanceof ApiError && err.status === 422) {
    const body = err.body as
      { contract_error_code?: number; contract_error_name?: string } | undefined;
    throw new ContractError(
      body?.contract_error_code ?? null,
      body?.contract_error_name ?? null,
      err.message,
    );
  }
  throw err;
}

async function guarded<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    rethrow(err);
  }
}

// ---- Reads -------------------------------------------------------------

export function getContractInfo(): Promise<ContractInfoResponse> {
  return guarded(() => api.get<ContractInfoResponse>("/contract/info"));
}

/**
 * Fetch a bridge by its ON-CHAIN u64 id (as a string). This is never a
 * Supabase UUID — see `resolveOnChainBridgeId`.
 */
export function getOnChainBridge(onChainBridgeId: string): Promise<OnChainBridgeResponse> {
  if (!/^\d+$/.test(onChainBridgeId)) {
    return Promise.reject(
      new Error(
        `"${onChainBridgeId}" is not an on-chain bridge id. The contract uses numeric u64 ids; Supabase UUIDs are a different identifier and cannot be converted.`,
      ),
    );
  }
  return guarded(() => api.get<OnChainBridgeResponse>(`/contract/bridge/${onChainBridgeId}`));
}

export function getQuoteLocal(
  onChainBridgeId: string,
  bucketId: number,
): Promise<QuoteLocalResponse> {
  return guarded(() =>
    api.get<QuoteLocalResponse>(
      `/contract/bridge/${onChainBridgeId}/bucket/${bucketId}/quote-local`,
    ),
  );
}

export function getTransactionStatus(hash: string): Promise<TransactionStatusResponse> {
  return guarded(() => api.get<TransactionStatusResponse>(`/contract/transaction/${hash}`));
}

// ---- Build unsigned transactions ---------------------------------------
//
// Each returns an XDR that only `authorizing_address` can sign. A successful
// build means "this would succeed if signed and submitted" — it is NOT
// evidence that anything happened on-chain.

export function buildCreateBridge(input: {
  sender_address: string;
  recipient_address: string;
  buckets: BucketInput[];
}): Promise<BuildUnsignedResponse> {
  return guarded(() => api.post<BuildUnsignedResponse>("/contract/bridge/build-create", input));
}

export function buildSpend(
  onChainBridgeId: string,
  input: {
    recipient_address: string;
    bucket_id: number;
    destination: string;
    amount: string;
  },
): Promise<BuildUnsignedResponse> {
  return guarded(() =>
    api.post<BuildUnsignedResponse>(`/contract/bridge/${onChainBridgeId}/build-spend`, input),
  );
}

export function buildRequestSpend(
  onChainBridgeId: string,
  input: {
    recipient_address: string;
    bucket_id: number;
    destination: string;
    amount: string;
    memo: string;
  },
): Promise<BuildUnsignedResponse> {
  return guarded(() =>
    api.post<BuildUnsignedResponse>(
      `/contract/bridge/${onChainBridgeId}/build-request-spend`,
      input,
    ),
  );
}

export function buildApproveSpend(
  onChainBridgeId: string,
  input: { sender_address: string; request_id: string },
): Promise<BuildUnsignedResponse> {
  return guarded(() =>
    api.post<BuildUnsignedResponse>(
      `/contract/bridge/${onChainBridgeId}/build-approve-spend`,
      input,
    ),
  );
}

export function buildSetAllowlist(
  onChainBridgeId: string,
  input: { recipient_address: string; bucket_id: number; merchants: string[] },
): Promise<BuildUnsignedResponse> {
  return guarded(() =>
    api.post<BuildUnsignedResponse>(
      `/contract/bridge/${onChainBridgeId}/build-set-allowlist`,
      input,
    ),
  );
}

export function buildReclaim(
  onChainBridgeId: string,
  input: { sender_address: string; bucket_id: number },
): Promise<BuildUnsignedResponse> {
  return guarded(() =>
    api.post<BuildUnsignedResponse>(`/contract/bridge/${onChainBridgeId}/build-reclaim`, input),
  );
}

// ---- Submit ------------------------------------------------------------

export function submitSignedXdr(signedXdr: string): Promise<SubmitResponse> {
  return guarded(() => api.post<SubmitResponse>("/contract/submit", { signedXdr }));
}

/**
 * Record the mapping from a Supabase bridge record to its on-chain bridge.
 * Only the transaction hash is sent; the backend derives the on-chain id from
 * the confirmed transaction itself.
 */
export function linkOnChainBridge(
  supabaseBridgeId: string,
  txHash: string,
): Promise<LinkOnChainResponse> {
  return guarded(() =>
    api.post<LinkOnChainResponse>(`/bridge/${supabaseBridgeId}/link-onchain`, {
      tx_hash: txHash,
    }),
  );
}
