"use client";

// The build -> verify -> sign -> submit -> poll flow for every mutating
// PurposeVault call.
//
// Safety rules encoded here:
//
//  * The connected wallet is compared against `authorizing_address` BEFORE a
//    signature is requested. The contract checks `require_auth()` AND that the
//    address matches the bridge's stored sender/recipient, so signing with the
//    wrong wallet would simply fail on-chain after the user had approved it.
//  * Success is only ever reported when the NETWORK reports SUCCESS. Producing
//    an unsigned XDR is not success, and a transaction that has not reached a
//    ledger is reported as pending with its hash.

import { useCallback, useState } from "react";
import { useWallet } from "./provider";
import { UserRejectedError, WrongNetworkError } from "./freighter";
import { walletAuthorizationError, wrongWalletMessage } from "./authorization";
import { ContractError, submitSignedXdr } from "@/lib/api/contract";
import { ApiError } from "@/lib/api/client";
import type { BuildUnsignedResponse, SubmitResponse } from "@puente/shared";

export type ActionPhase =
  | "idle"
  | "building"
  | "awaiting-signature"
  | "submitting"
  | "pending"
  | "success"
  /** The user dismissed Freighter. Nothing was submitted — not a failure. */
  | "cancelled"
  | "error";

export interface ActionOutcome {
  phase: ActionPhase;
  /** Populated once the network confirms. */
  hash: string | null;
  ledger: number | null;
  /** The contract's return value, e.g. a new bridge id. */
  returnValue: string | null;
  /** Non-fatal cautions surfaced by the build step. */
  warnings: string[];
  error: string | null;
  contractErrorCode: number | null;
  contractErrorName: string | null;
}

const IDLE: ActionOutcome = {
  phase: "idle",
  hash: null,
  ledger: null,
  returnValue: null,
  warnings: [],
  error: null,
  contractErrorCode: null,
  contractErrorName: null,
};

/** Mismatch between the connected wallet and the required signer. */
export class WrongWalletError extends Error {
  constructor(
    public readonly required: string,
    public readonly connected: string | null,
  ) {
    super(wrongWalletMessage(required, connected));
    this.name = "WrongWalletError";
  }
}

function describe(err: unknown): Partial<ActionOutcome> {
  // A dismissal is a cancellation, not a failed transaction. Nothing was
  // submitted, so it must not be reported as an error state.
  if (err instanceof UserRejectedError) {
    return { phase: "cancelled", error: err.message };
  }
  if (err instanceof WrongNetworkError) {
    return { phase: "error", error: err.message };
  }
  if (err instanceof ContractError) {
    return {
      phase: "error",
      error: err.message,
      contractErrorCode: err.code,
      contractErrorName: err.errorName,
    };
  }
  if (err instanceof ApiError) {
    // 502/503 are infrastructure, not contract rejections — say so plainly
    // rather than hiding the RPC failure behind a generic message.
    const detail =
      err.status === 502
        ? " (backend or Soroban RPC failure, not a contract rejection)"
        : err.status === 503
          ? " (server configuration problem)"
          : "";
    return { phase: "error", error: `${err.message}${detail}` };
  }
  return {
    phase: "error",
    error: err instanceof Error ? err.message : "Unexpected error",
  };
}

export function useContractAction() {
  const { publicKey, signTransaction } = useWallet();
  const [outcome, setOutcome] = useState<ActionOutcome>(IDLE);

  const reset = useCallback(() => setOutcome(IDLE), []);

  /**
   * `build` must resolve to an unsigned transaction from the backend.
   * Returns the submit response on success, or null if anything stopped it.
   */
  const run = useCallback(
    async (build: () => Promise<BuildUnsignedResponse>): Promise<SubmitResponse | null> => {
      setOutcome({ ...IDLE, phase: "building" });

      let built: BuildUnsignedResponse;
      try {
        built = await build();
      } catch (err) {
        setOutcome({ ...IDLE, ...describe(err) } as ActionOutcome);
        return null;
      }

      const warnings = built.warnings ?? [];

      // Refuse to request a signature from the wrong wallet.
      const authError = walletAuthorizationError(publicKey, built.authorizing_address);
      if (authError) {
        setOutcome({ ...IDLE, phase: "error", warnings, error: authError });
        return null;
      }

      let signedXdr: string;
      try {
        setOutcome({ ...IDLE, phase: "awaiting-signature", warnings });
        signedXdr = await signTransaction(built.xdr, built.network_passphrase);
      } catch (err) {
        setOutcome({ ...IDLE, warnings, ...describe(err) } as ActionOutcome);
        return null;
      }

      try {
        setOutcome({ ...IDLE, phase: "submitting", warnings });
        const result = await submitSignedXdr(signedXdr);

        if (result.status === "SUCCESS") {
          setOutcome({
            ...IDLE,
            phase: "success",
            warnings,
            hash: result.hash,
            ledger: "ledger" in result ? (result.ledger ?? null) : null,
            returnValue: "return_value" in result ? (result.return_value ?? null) : null,
          });
          return result;
        }

        if (result.status === "PENDING") {
          setOutcome({
            ...IDLE,
            phase: "pending",
            warnings,
            hash: result.hash,
            error:
              "detail" in result && result.detail
                ? result.detail
                : "Transaction submitted but not yet confirmed.",
          });
          return result;
        }

        setOutcome({
          ...IDLE,
          phase: "error",
          warnings,
          hash: result.hash ?? null,
          error: `Network reported status ${result.status}.`,
        });
        return result;
      } catch (err) {
        setOutcome({ ...IDLE, warnings, ...describe(err) } as ActionOutcome);
        return null;
      }
    },
    [publicKey, signTransaction],
  );

  return {
    ...outcome,
    run,
    reset,
    busy: ["building", "awaiting-signature", "submitting"].includes(outcome.phase),
  };
}
