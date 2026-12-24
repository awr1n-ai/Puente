// Real on-chain PurposeVault endpoints.
//
// Read endpoints are public simulations against the live contract and return
// genuine chain state. Write endpoints do NOT execute anything: they return an
// unsigned XDR for the user's wallet to sign, because the contract requires the
// sender's or recipient's own authorization and this backend holds no user
// keys. Submission is a separate step that takes the wallet-signed XDR.
//
// The pre-existing /api/bridge routes are untouched: those persist off-chain
// Supabase intent records and are what /web currently calls.

const express = require("express");
const router = express.Router();

const requireApiAuth = require("../middleware/requireApiAuth");
const purposeVault = require("../services/purposeVault");
// This router is the single validation boundary: every request is fully
// validated and converted to contract types HERE, before any simulation work,
// so malformed input costs no RPC round-trip and is unit-testable offline.
const {
  ValidationError,
  assertAccountAddress,
  assertAnyAddress,
  assertMemo,
  usdcToBaseUnits,
  toBucketInputs,
  toMerchantList,
} = require("../services/contractUtils");
const {
  NETWORK_PASSPHRASE,
  SOROBAN_RPC_URL,
  PURPOSE_VAULT_CONTRACT_ID,
  PURPOSE_VAULT_WASM_HASH,
  USDC_SAC_CONTRACT_ID,
  USDC_ISSUER,
  USDC_CODE,
  USDC_DECIMALS,
  ORACLE_CONFIGURED,
} = require("../config/contract");

/**
 * Translate a thrown error into the right status.
 *
 * 400 — the request was malformed (caught before touching the chain)
 * 422 — the contract itself rejected the call, with its frozen wire code
 * 502 — RPC/network failed. Never reported as a contract rejection.
 */
function handleError(res, err) {
  if (err instanceof ValidationError) {
    return res.status(400).json({ ok: false, error: err.message });
  }

  if (err instanceof purposeVault.ContractCallError) {
    return res.status(422).json({
      ok: false,
      error: err.message,
      contract_error_code: err.code,
      contract_error_name: err.errorName,
    });
  }

  return res.status(502).json({
    ok: false,
    error: err?.message || "Soroban RPC request failed",
    detail: "This is an infrastructure or RPC failure, not a contract rejection.",
  });
}

const wrap = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (err) {
    handleError(res, err);
  }
};

function bridgeId(req) {
  const raw = req.params.bridgeId;
  if (!/^\d+$/.test(raw)) {
    throw new ValidationError(`bridge_id must be a non-negative integer, got "${raw}"`);
  }
  return raw;
}

function bucketId(req) {
  const raw = req.params.bucketId;
  if (!/^\d+$/.test(raw)) {
    throw new ValidationError(`bucket_id must be a non-negative integer, got "${raw}"`);
  }
  return raw;
}

/** bucket_id arriving in a JSON body rather than the path. */
function assertBucketId(value) {
  if (value === undefined || value === null || !/^\d+$/.test(String(value))) {
    throw new ValidationError(`bucket_id must be a non-negative integer, got "${value}"`);
  }
  return Number(value);
}

/** Convert a human USDC amount to i128 base units, rejecting zero. */
function assertPositiveAmount(amount) {
  const base = usdcToBaseUnits(amount);
  if (base <= 0n) {
    throw new ValidationError("amount must be greater than zero");
  }
  return base;
}

// ---- Read ------------------------------------------------------------

/** Configuration plus a live read of the contract's immutable token config. */
router.get(
  "/info",
  wrap(async (req, res) => {
    const usdcToken = await purposeVault.getUsdcToken();

    res.json({
      ok: true,
      network: "TESTNET",
      network_passphrase: NETWORK_PASSPHRASE,
      rpc_url: SOROBAN_RPC_URL,
      contract_id: PURPOSE_VAULT_CONTRACT_ID,
      wasm_hash: PURPOSE_VAULT_WASM_HASH,
      usdc: {
        sac: USDC_SAC_CONTRACT_ID,
        code: USDC_CODE,
        issuer: USDC_ISSUER,
        decimals: USDC_DECIMALS,
      },
      // Read back from the deployed contract, not from config.
      usdc_token_onchain: usdcToken,
      usdc_token_matches_config: usdcToken === USDC_SAC_CONTRACT_ID,
      oracle_configured: ORACLE_CONFIGURED,
      quote_local_status: ORACLE_CONFIGURED
        ? "available"
        : "unavailable: no oracle configured, quote_local fails closed with #15 MissingOraclePrice",
    });
  }),
);

router.get(
  "/bridge/:bridgeId",
  wrap(async (req, res) => {
    const bridge = await purposeVault.getBridge(bridgeId(req));
    res.json({ ok: true, source: "on-chain", bridge });
  }),
);

router.get(
  "/bridge/:bridgeId/bucket/:bucketId/quote-local",
  wrap(async (req, res) => {
    const quote = await purposeVault.quoteLocal(bridgeId(req), bucketId(req));
    res.json({ ok: true, ...quote });
  }),
);

router.get(
  "/transaction/:hash",
  wrap(async (req, res) => {
    const result = await purposeVault.getTransaction(req.params.hash);
    res.json({ ok: true, ...result });
  }),
);

// ---- Build unsigned transactions --------------------------------------
//
// Each returns { xdr, authorizing_address, ... }. The wallet belonging to
// authorizing_address must sign it; no other key can.

router.post(
  "/bridge/build-create",
  requireApiAuth,
  wrap(async (req, res) => {
    const { sender_address, recipient_address, buckets } = req.body || {};
    const built = await purposeVault.buildCreateBridge({
      sender: assertAccountAddress(sender_address, "sender"),
      recipient: assertAccountAddress(recipient_address, "recipient"),
      bucketInputs: toBucketInputs(buckets),
    });
    res.json({ ok: true, action: "create_bridge", ...built });
  }),
);

router.post(
  "/bridge/:bridgeId/build-spend",
  requireApiAuth,
  wrap(async (req, res) => {
    const { recipient_address, bucket_id, destination, amount } = req.body || {};
    const built = await purposeVault.buildSpend({
      recipient: assertAccountAddress(recipient_address, "recipient"),
      bridgeId: bridgeId(req),
      bucketId: assertBucketId(bucket_id),
      destination: assertAnyAddress(destination, "destination"),
      amountBase: assertPositiveAmount(amount),
    });
    res.json({ ok: true, action: "spend", ...built });
  }),
);

router.post(
  "/bridge/:bridgeId/build-request-spend",
  requireApiAuth,
  wrap(async (req, res) => {
    const { recipient_address, bucket_id, destination, amount, memo } = req.body || {};
    const built = await purposeVault.buildRequestSpend({
      recipient: assertAccountAddress(recipient_address, "recipient"),
      bridgeId: bridgeId(req),
      bucketId: assertBucketId(bucket_id),
      destination: assertAnyAddress(destination, "destination"),
      amountBase: assertPositiveAmount(amount),
      memo: assertMemo(memo),
    });
    res.json({ ok: true, action: "request_spend", ...built });
  }),
);

router.post(
  "/bridge/:bridgeId/build-approve-spend",
  requireApiAuth,
  wrap(async (req, res) => {
    const { sender_address, request_id } = req.body || {};
    if (request_id === undefined || request_id === null || !/^\d+$/.test(String(request_id))) {
      throw new ValidationError("request_id must be a non-negative integer");
    }
    const built = await purposeVault.buildApproveSpend({
      sender: assertAccountAddress(sender_address, "sender"),
      bridgeId: bridgeId(req),
      requestId: String(request_id),
    });
    res.json({ ok: true, action: "approve_spend", ...built });
  }),
);

router.post(
  "/bridge/:bridgeId/build-set-allowlist",
  requireApiAuth,
  wrap(async (req, res) => {
    const { recipient_address, bucket_id, merchants } = req.body || {};
    const built = await purposeVault.buildSetAllowlist({
      recipient: assertAccountAddress(recipient_address, "recipient"),
      bridgeId: bridgeId(req),
      bucketId: assertBucketId(bucket_id),
      merchants: toMerchantList(merchants),
    });
    res.json({ ok: true, action: "set_allowlist", ...built });
  }),
);

router.post(
  "/bridge/:bridgeId/build-reclaim",
  requireApiAuth,
  wrap(async (req, res) => {
    const { sender_address, bucket_id } = req.body || {};
    const built = await purposeVault.buildReclaim({
      sender: assertAccountAddress(sender_address, "sender"),
      bridgeId: bridgeId(req),
      bucketId: assertBucketId(bucket_id),
    });
    res.json({ ok: true, action: "reclaim", ...built });
  }),
);

// ---- Submit ------------------------------------------------------------

router.post(
  "/submit",
  requireApiAuth,
  wrap(async (req, res) => {
    const { signedXdr } = req.body || {};
    const result = await purposeVault.submitSignedXdr(signedXdr);
    res.status(result.submitted ? 200 : 400).json({ ok: result.submitted, ...result });
  }),
);

module.exports = router;
