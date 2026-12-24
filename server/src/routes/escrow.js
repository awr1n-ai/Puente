const requireApiAuth = require("../middleware/requireApiAuth");
const express = require("express");
const router = express.Router();
async function getStellarSdk() {
  return await import("@stellar/stellar-sdk");
}

const { getSupabase, isSupabaseConfigured } = require("../config/supabase");
const requireSupabase = require("../middleware/requireSupabase");
const TRUSTLESS_BASE_URL =
  process.env.TRUSTLESS_WORK_BASE_URL || "https://dev.api.trustlesswork.com";
const STELLAR_PASSPHRASE =
  process.env.STELLAR_NETWORK_PASSPHRASE || "Test SDF Network ; September 2015";

router.get("/health", (req, res) => {
  res.json({ ok: true, service: "trustless-work-escrow" });
});

router.get("/config", (req, res) => {
  res.json({
    ok: true,
    baseUrl: TRUSTLESS_BASE_URL,
    hasApiKey: Boolean(process.env.TRUSTLESS_WORK_API_KEY),
    hasSupabase: isSupabaseConfigured(),
  });
});

function validateEscrowPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Request body must be a JSON object";
  }
  if (!payload.roles || typeof payload.roles !== "object" || Array.isArray(payload.roles)) {
    return "roles object is required";
  }
  if (!Array.isArray(payload.milestones) || payload.milestones.length === 0) {
    return "milestones must be a non-empty array";
  }
  for (let i = 0; i < payload.milestones.length; i += 1) {
    const m = payload.milestones[i];
    if (!m || typeof m !== "object") {
      return `milestones[${i}] must be an object`;
    }
    const amt = Number(m.amount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > 1000000) {
      return `milestones[${i}].amount must be a positive number up to 1,000,000`;
    }
    if (typeof m.description !== "string" || !m.description.trim()) {
      return `milestones[${i}].description is required`;
    }
  }
  return null;
}

router.post("/create", requireApiAuth, requireSupabase, async (req, res) => {
  try {
    const apiKey = (process.env.TRUSTLESS_WORK_API_KEY || "").trim();
    if (!apiKey) {
      return res.status(500).json({ ok: false, error: "Missing TRUSTLESS_WORK_API_KEY" });
    }

    const payload = req.body || {};
    const validationError = validateEscrowPayload(payload);
    if (validationError) {
      return res.status(400).json({ ok: false, error: validationError });
    }
    const response = await fetch(`${TRUSTLESS_BASE_URL}/deployer/multi-release`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return res.status(response.status).json({
        ok: false,
        trustlessStatus: response.status,
        data,
      });
    }

    let signedTransaction = null;
    let sendResult = null;
    const secret = (process.env.RELAYER_SECRET_KEY || "").trim();
    const unsignedXdr = data.unsignedTransaction || data.data?.unsignedTransaction;

    if (unsignedXdr && secret) {
      const { Keypair, Transaction } = await getStellarSdk();
      const kp = Keypair.fromSecret(secret);
      const tx = new Transaction(unsignedXdr, STELLAR_PASSPHRASE);
      tx.sign(kp);
      signedTransaction = tx.toXDR();

      const sendRes = await fetch(`${TRUSTLESS_BASE_URL}/helper/send-transaction`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify({ signedXdr: signedTransaction }),
      });
      sendResult = await sendRes.json().catch(() => ({}));
    }

    const contractId =
      sendResult?.contractId ||
      sendResult?.data?.contractId ||
      data.contractId ||
      data.data?.contractId ||
      null;

    const milestones = Array.isArray(payload.milestones) ? payload.milestones : [];
    const totalAmount = milestones.reduce((sum, m) => sum + Number(m.amount || 0), 0);
    const payerAddress =
      payload.roles?.approver || payload.signer || process.env.RELAYER_PUBLIC_KEY || "";
    const payeeAddress =
      milestones[0]?.receiver ||
      payload.roles?.serviceProvider ||
      payload.roles?.releaseSigner ||
      payerAddress;

    let dbRecord = null;
    let dbError = null;

    if (isSupabaseConfigured() && contractId) {
      const supabase = getSupabase();
      const { data: inserted, error: insertErr } = await supabase
        .from("escrows")
        .insert([
          {
            contract_id: contractId,
            escrow_provider: "trustless_work",
            payer_address: payerAddress,
            payee_address: payeeAddress,
            asset_code: payload.trustline?.symbol || "USDC",
            amount: totalAmount,
            status: sendResult?.status === "SUCCESS" ? "created" : "pending",
            metadata: {
              engagementId: payload.engagementId || null,
              title: payload.title || null,
              description: payload.description || null,
              platformFee: payload.platformFee ?? 0,
              roles: payload.roles || {},
              milestones,
              sendResult: sendResult || null,
            },
          },
        ])
        .select()
        .single();

      dbRecord = inserted || null;
      dbError = insertErr || null;
    }

    let txRecord = null;
    let txError = null;
    if (dbRecord) {
      const supabase = getSupabase();
      const txHash = sendResult?.hash || sendResult?.txHash || null;
      const amount = Number(req.body?.milestones?.[0]?.amount ?? req.body?.amount ?? 0);
      const assetCode = req.body?.trustline?.symbol || req.body?.asset_code || "USDC";
      const { data: txInserted, error: txErr } = await supabase
        .from("transactions")
        .insert({
          escrow_id: dbRecord.id,
          tx_hash: txHash,
          rail: "stellar_soroban",
          direction: "outbound",
          amount,
          asset_code: assetCode,
          status: txHash ? "confirmed" : "pending",
          raw_payload: sendResult || data || null,
        })
        .select()
        .single();
      txRecord = txInserted || null;
      txError = txErr || null;
    }

    return res.status(response.status).json({
      ok: true,
      trustlessStatus: response.status,
      data,
      signedTransaction,
      sendResult,
      escrow: dbRecord,
      dbError,
      transaction: txRecord,
      txError,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
