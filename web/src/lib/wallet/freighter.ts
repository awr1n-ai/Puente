'use client';

// Freighter wallet integration — @stellar/freighter-api v6.x
// Uses dynamic imports so the package is never evaluated during SSR
// (it accesses browser globals at module load time).

type FreighterResult<T> = T | { error: string };
function hasError<T>(r: FreighterResult<T>): r is { error: string } {
  return r != null && typeof r === 'object' && 'error' in r;
}

export async function checkFreighterInstalled(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const { isConnected } = await import('@stellar/freighter-api');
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
    throw new Error(
      'Freighter wallet is not installed. Install it from freighter.app'
    );
  }

  const { requestAccess, getAddress } = await import('@stellar/freighter-api');

  const access = await requestAccess();
  if (hasError(access)) {
    throw new Error((access as { error: string }).error ?? 'User rejected wallet access');
  }
  const accessWithAddress = access as { address?: string };
  if (accessWithAddress.address) return accessWithAddress.address;

  // Fallback: getAddress if requestAccess doesn't return address
  const addr = await getAddress();
  if (hasError(addr)) {
    throw new Error((addr as { error: string }).error ?? 'Freighter did not return an address');
  }
  return (addr as { address: string }).address;
}

export async function disconnectFreighter(): Promise<void> {
  // Freighter v6 has no programmatic disconnect — clear local state only.
}

export async function signXdr(
  xdr: string,
  networkPassphrase: string
): Promise<string> {
  if (typeof window === 'undefined') {
    throw new Error('Cannot sign transaction on server side');
  }
  const { signTransaction } = await import('@stellar/freighter-api');
  const result = await signTransaction(xdr, { networkPassphrase });
  if (hasError(result)) {
    throw new Error((result as { error: string }).error ?? 'User rejected the transaction');
  }
  return (result as { signedTxXdr: string }).signedTxXdr;
}
