'use client';

// Freighter wallet integration — @stellar/freighter-api v6.x
//
// v6 API reference:
//   isConnected() → { isConnected: boolean } | { error: string }
//   requestAccess() → { address: string } | { error: string }
//   getAddress() → { address: string } | { error: string }
//   signTransaction(xdr, opts) → { signedTxXdr: string } | { error: string }

import {
  isConnected,
  requestAccess,
  getAddress,
  signTransaction,
} from '@stellar/freighter-api';

type FreighterResult<T> = T | { error: string };
function hasError<T>(r: FreighterResult<T>): r is { error: string } {
  return r != null && typeof r === 'object' && 'error' in r;
}

export async function checkFreighterInstalled(): Promise<boolean> {
  try {
    const result = await isConnected();
    if (hasError(result)) return false;
    return Boolean(result.isConnected);
  } catch {
    return false;
  }
}

export async function connectFreighter(): Promise<string> {
  const installed = await checkFreighterInstalled();
  if (!installed) {
    throw new Error(
      'Freighter wallet is not installed. Install it from freighter.app'
    );
  }

  const access = await requestAccess();
  if (hasError(access)) {
    throw new Error(access.error ?? 'User rejected wallet access');
  }
  if (access.address) return access.address;

  // Fallback: getAddress if requestAccess doesn't return address
  const addr = await getAddress();
  if (hasError(addr)) {
    throw new Error(addr.error ?? 'Freighter did not return an address');
  }
  return addr.address;
}

export async function disconnectFreighter(): Promise<void> {
  // Freighter v6 has no programmatic disconnect — clear local state only.
}

export async function signXdr(
  xdr: string,
  networkPassphrase: string
): Promise<string> {
  const result = await signTransaction(xdr, {
    networkPassphrase,
  });
  if (hasError(result)) {
    throw new Error(result.error ?? 'User rejected the transaction');
  }
  return result.signedTxXdr;
}
