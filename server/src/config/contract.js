// PurposeVault on-chain configuration for the Express backend.
//
// These values MIRROR packages/shared/config.ts, which is the canonical
// declaration for TypeScript consumers. /server is plain CommonJS JavaScript
// and cannot import that TypeScript module without introducing a build-order
// dependency on `pnpm -r build` before `node src/index.js`; the repo README
// already records that "/server's current implementation predates
// @puente/shared" and tracks the migration as follow-up. This file is the one
// place in /server where these constants live — do not re-declare them in a
// route.
//
// Every value is public on-chain data. NO SECRETS HERE. Secret keys come from
// the environment and are never read by this module.
require("dotenv").config();

/** Stellar Testnet passphrase — binds every signature to Testnet. */
const NETWORK_PASSPHRASE =
  process.env.STELLAR_NETWORK_PASSPHRASE || "Test SDF Network ; September 2015";

/** Soroban RPC used for simulation, submission and polling. */
const SOROBAN_RPC_URL = process.env.SOROBAN_RPC_URL || "https://soroban-testnet.stellar.org";

/** The audited, deployed PurposeVault. */
const PURPOSE_VAULT_CONTRACT_ID =
  process.env.PURPOSE_VAULT_CONTRACT_ID ||
  "CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76";

const PURPOSE_VAULT_WASM_HASH = "4f5d65eb96c807bde004725aad593bdf47444071f8b3843b04607638609cd25e";

/** Circle's USDC Stellar Asset Contract on Testnet. */
const USDC_SAC_CONTRACT_ID =
  process.env.USDC_SAC_CONTRACT_ID || "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const USDC_CODE = "USDC";
const USDC_DECIMALS = 7;

/**
 * Source account used only as the simulation source for read-only calls.
 * Simulation needs *some* account to build a footprint against; it never
 * signs and never spends. Defaults to the (public) deployer address.
 */
const READ_SOURCE_PUBLIC_KEY =
  process.env.READ_SOURCE_PUBLIC_KEY || "GAM2NCUTORBSS5IBZUEDXSUV3A6OPHCWRUGCPJJVPUDG34QQRK5ZA5OK";

/**
 * This deployment has no oracle wired in, so `quote_local` always fails
 * closed with #15 MissingOraclePrice. Never substitute an invented FX rate.
 */
const ORACLE_CONFIGURED = false;

/** Superseded, weaker deployment — must never be targeted. */
const SUPERSEDED_CONTRACT_IDS = ["CCBMFGARYTTBOVXBZNUD6NMRLVFQ7MGXF5MOAXUK3CBZO75EL2NC5VBQ"];

if (SUPERSEDED_CONTRACT_IDS.includes(PURPOSE_VAULT_CONTRACT_ID)) {
  throw new Error(
    `PURPOSE_VAULT_CONTRACT_ID is set to the superseded contract ${PURPOSE_VAULT_CONTRACT_ID}. ` +
      "That deployment accepts a caller-supplied token and omits authenticating addresses. Refusing to start.",
  );
}

module.exports = {
  NETWORK_PASSPHRASE,
  SOROBAN_RPC_URL,
  PURPOSE_VAULT_CONTRACT_ID,
  PURPOSE_VAULT_WASM_HASH,
  USDC_SAC_CONTRACT_ID,
  USDC_ISSUER,
  USDC_CODE,
  USDC_DECIMALS,
  READ_SOURCE_PUBLIC_KEY,
  ORACLE_CONFIGURED,
  SUPERSEDED_CONTRACT_IDS,
};
