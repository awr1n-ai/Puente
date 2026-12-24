// Single source of truth for network + contract configuration.
//
// Never hard-code an RPC URL, asset code, or contract ID anywhere else in
// the repo — import from "@puente/shared" instead.
//
// Every value below was verified against the live network during the
// PurposeVault deployment and bindings tasks; none of it is guessed. The
// authoritative record is contracts/purpose-vault/DEPLOYMENT.md.
//
// NO SECRETS BELONG IN THIS FILE. Public keys and contract addresses are
// public on-chain data. Secret keys, API keys and seeds are supplied only
// through environment variables and must never appear here.

export const STELLAR_NETWORK = "testnet" as const;

/** Passphrase that binds every signature to Testnet. */
export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015" as const;

/** Soroban RPC endpoint used for simulation, submission and polling. */
export const STELLAR_RPC_URL = "https://soroban-testnet.stellar.org/" as const;

/**
 * Deployed PurposeVault contract. Verified reproducible: rebuilding the
 * committed contract source yields a WASM whose sha256 equals
 * PURPOSE_VAULT_WASM_HASH, which is the hash the network reports for this
 * instance.
 */
export const PURPOSE_VAULT_CONTRACT_ID =
  "CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76" as const;

export const PURPOSE_VAULT_WASM_HASH =
  "4f5d65eb96c807bde004725aad593bdf47444071f8b3843b04607638609cd25e" as const;

/**
 * Circle's USDC Stellar Asset Contract on Testnet. Derived deterministically
 * from the issuer below via `stellar contract id asset`, and confirmed by
 * reading `symbol`/`name`/`decimals` back off-chain.
 *
 * Testnet carries many impostor assets also coded "USDC". Only this issuer is
 * correct; never select a testnet USDC issuer by asset code alone.
 */
export const USDC_SAC_CONTRACT_ID =
  "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA" as const;

export const USDC_ASSET = {
  code: "USDC",
  issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
} as const;

/** USDC on Stellar has 7 decimals, so 1 USDC === 10_000_000 base units. */
export const USDC_DECIMALS = 7 as const;

/**
 * An older, weaker PurposeVault is also live on Testnet. Its `create_bridge`
 * accepts a caller-supplied token and its mutating calls take no
 * authenticating address. It is superseded and must never be targeted.
 */
export const SUPERSEDED_CONTRACT_IDS = [
  "CCBMFGARYTTBOVXBZNUD6NMRLVFQ7MGXF5MOAXUK3CBZO75EL2NC5VBQ",
] as const;

/**
 * The contract's `quote_local` entrypoint is deliberately fail-closed: no
 * oracle is configured on this deployment, so it always returns
 * `#15 MissingOraclePrice`. Local-currency amounts must therefore be shown as
 * unavailable — never substitute an invented or hard-coded FX rate.
 */
export const ORACLE_CONFIGURED = false as const;

// ---- Amount conversion -------------------------------------------------
//
// The contract stores every amount as an i128 count of USDC base units.
// Converting through JavaScript `number` loses precision above 2^53 and
// introduces binary-fraction error on ordinary decimals, so conversion goes
// through strings and BigInt only.

const SCALE = 10n ** BigInt(USDC_DECIMALS);

/**
 * Convert a human USDC amount ("25", "25.5", 25) to base units.
 * Throws on anything that is not a non-negative decimal with at most
 * USDC_DECIMALS fractional digits — silently truncating a user's amount
 * would be worse than refusing it.
 */
export function usdcToBaseUnits(amount: string | number): bigint {
  const text = typeof amount === "number" ? amount.toString() : amount.trim();

  if (!/^\d+(\.\d+)?$/.test(text)) {
    throw new Error(`Invalid USDC amount "${text}": expected a non-negative decimal number`);
  }

  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > USDC_DECIMALS) {
    throw new Error(
      `Invalid USDC amount "${text}": at most ${USDC_DECIMALS} decimal places are representable`,
    );
  }

  const padded = fraction.padEnd(USDC_DECIMALS, "0");
  return BigInt(whole) * SCALE + BigInt(padded || "0");
}

/** Convert base units back to a human decimal string, without rounding. */
export function baseUnitsToUsdc(base: bigint | string): string {
  const value = typeof base === "string" ? BigInt(base) : base;
  const negative = value < 0n;
  const abs = negative ? -value : value;

  const whole = abs / SCALE;
  const fraction = (abs % SCALE).toString().padStart(USDC_DECIMALS, "0").replace(/0+$/, "");

  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}
