// Single source of truth for network + contract configuration.
//
// Never hard-code an RPC URL, asset code, or contract ID anywhere else in
// the repo — import from "@puente/shared" instead.
//
// All values below are explicitly unset. None of them may be guessed or
// invented; each is a real decision pending Aryan (or, for the contract ID,
// pending an actual testnet deployment).

export const STELLAR_NETWORK = "testnet" as const;

// TODO(Aryan): confirm the testnet Soroban RPC URL to standardize on.
export const STELLAR_RPC_URL: string | undefined = undefined;

// TODO(Aryan): confirm the testnet USDC asset code + issuer.
export const USDC_ASSET: { code: string; issuer: string } | undefined = undefined;

// TODO(Aryan): set only after PurposeVault is actually compiled and deployed
// to testnet. Never invent a placeholder contract ID here.
export const PURPOSE_VAULT_CONTRACT_ID: string | undefined = undefined;
