"use client";

// Freighter wallet integration — @stellar/freighter-api v6.x
// Uses dynamic imports so the package is never evaluated during SSR
// (it accesses browser globals at module load time).

type FreighterResult<T> = T | { error: string };
function hasError<T>(r: FreighterResult<T>): r is { error: string } {
  return r != null && typeof r === "object" && "error" in r;
}

export async function checkFreighterInstalled(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const { isConnected } = await import("@stellar/freighter-api");
    const result = await isConnected();
    if (hasError(result)) return false;
    return Boolean((result as { isConnected: boolean }).isConnected);
  } catch {
    return false;
  }
}

export async function connectFreighter(): Promise<string> {
  const installed = await checkFreighterInstalled();
  if (!installed) {
    throw new Error("Freighter wallet is not installed. Install it from freighter.app");
  }

  const { requestAccess, getAddress } = await import("@stellar/freighter-api");

  const access = await requestAccess();
  if (hasError(access)) {
    const message = (access as { error: string }).error ?? "Freighter denied access";
    if (isRejection(message)) throw new UserRejectedError("You declined the connection request.");
    throw new Error(message);
  }
  const accessWithAddress = access as { address?: string };
  if (accessWithAddress.address) return accessWithAddress.address;

  // Fallback: getAddress if requestAccess doesn't return address
  const addr = await getAddress();
  if (hasError(addr)) {
    throw new Error((addr as { error: string }).error ?? "Freighter did not return an address");
  }
  return (addr as { address: string }).address;
}

export async function disconnectFreighter(): Promise<void> {
  // Freighter v6 has no programmatic disconnect — clear local state only.
}

/** The user dismissed or declined a Freighter prompt. Not a failure. */
export class UserRejectedError extends Error {
  constructor(message = "You cancelled the request in Freighter.") {
    super(message);
    this.name = "UserRejectedError";
  }
}

/** The wallet is pointed at a different Stellar network than we require. */
export class WrongNetworkError extends Error {
  constructor(
    public readonly walletNetwork: string,
    public readonly walletPassphrase: string,
  ) {
    super(
      `Freighter is connected to ${walletNetwork || "an unknown network"}, but Puente runs on Stellar Testnet. Switch networks in Freighter and try again.`,
    );
    this.name = "WrongNetworkError";
  }
}

/** Freighter's own wording for a user dismissal varies; match the usual forms. */
function isRejection(message: string): boolean {
  return /declin|reject|denied|cancel|dismiss/i.test(message);
}

/** The network the wallet is currently pointed at. */
export async function getWalletNetwork(): Promise<{
  network: string;
  networkPassphrase: string;
}> {
  const { getNetwork } = await import("@stellar/freighter-api");
  const result = await getNetwork();
  if (hasError(result)) {
    throw new Error((result as { error: string }).error ?? "Could not read the wallet network");
  }
  const { network, networkPassphrase } = result as {
    network: string;
    networkPassphrase: string;
  };
  return { network, networkPassphrase };
}

/**
 * Sign an XDR with Freighter.
 *
 * Verifies the wallet is on the SAME network the transaction was built for
 * before prompting. Signing a Testnet transaction while the wallet sits on
 * Mainnet would otherwise produce a signature that can never be submitted —
 * or, worse, prompt the user about the wrong network entirely.
 *
 * A user dismissal is surfaced as UserRejectedError so callers can report it
 * as a cancellation rather than as a transaction failure.
 */
export async function signXdr(xdr: string, networkPassphrase: string): Promise<string> {
  if (typeof window === "undefined") {
    throw new Error("Cannot sign transaction on server side");
  }

  const wallet = await getWalletNetwork();
  if (wallet.networkPassphrase !== networkPassphrase) {
    throw new WrongNetworkError(wallet.network, wallet.networkPassphrase);
  }

  const { signTransaction } = await import("@stellar/freighter-api");
  const result = await signTransaction(xdr, { networkPassphrase });
  if (hasError(result)) {
    const message = (result as { error: string }).error ?? "Freighter did not return a signature";
    if (isRejection(message)) throw new UserRejectedError();
    throw new Error(message);
  }
  return (result as { signedTxXdr: string }).signedTxXdr;
}
