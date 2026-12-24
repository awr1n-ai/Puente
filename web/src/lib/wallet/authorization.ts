// The wallet-authorization rule, kept dependency-free so it can be unit
// tested directly on Node (which strips types but cannot run TypeScript
// parameter properties, used by the error classes elsewhere).
//
// Sender and recipient are NOT interchangeable. The contract checks
// `require_auth()` on a supplied address AND that the address matches the
// bridge's stored sender/recipient, so only an exact match can authorize.

/** Message explaining why `connected` may not sign for `required`. */
export function wrongWalletMessage(required: string, connected: string | null): string {
  return `This action must be authorized by ${required}, but the connected wallet is ${
    connected ?? "not connected"
  }. Switch accounts in Freighter and try again.`;
}

/**
 * Returns null when the connected wallet may authorize the action, otherwise
 * the message to display. Never performs fuzzy or prefix matching.
 */
export function walletAuthorizationError(
  connectedPublicKey: string | null,
  requiredAddress: string,
): string | null {
  if (!connectedPublicKey) return wrongWalletMessage(requiredAddress, null);
  if (connectedPublicKey !== requiredAddress) {
    return wrongWalletMessage(requiredAddress, connectedPublicKey);
  }
  return null;
}
