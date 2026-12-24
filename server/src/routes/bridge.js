const express = require("express");
const { getSupabase } = require("../config/supabase");
const router = express.Router();
const requireApiAuth = require("../middleware/requireApiAuth");
const requireSupabase = require("../middleware/requireSupabase");
const purposeVault = require("../services/purposeVault");

router.post("/create", requireApiAuth, requireSupabase, async (req, res) => {
  const supabase = getSupabase();
  try {
    const {
      source_chain = "stellar-testnet",
      destination_chain = "stellar-testnet",
      sender_address,
      recipient_address,
      asset_code = "USDC",
      amount,
      external_ref = null,
      escrow_id = null,
      contract_id = null,
      metadata = {},
    } = req.body || {};

    if (!sender_address || !recipient_address || amount === undefined || amount === null) {
      return res
        .status(400)
        .json({ ok: false, error: "sender_address, recipient_address, and amount are required" });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ ok: false, error: "amount must be a positive number" });
    }

    const mergedMetadata = {
      ...metadata,
      ...(contract_id ? { contract_id } : {}),
      ...(escrow_id ? { escrow_id } : {}),
    };

    const { data: bridgeRow, error: bridgeError } = await supabase
      .from("bridges")
      .insert([
        {
          source_chain,
          destination_chain,
          sender_address,
          recipient_address,
          asset_code,
          amount: numericAmount,
          status: "pending",
          external_ref,
          metadata: mergedMetadata,
        },
      ])
      .select()
      .single();

    if (bridgeError) {
      return res.status(400).json({ ok: false, error: bridgeError.message, details: bridgeError });
    }

    let linkedEscrow = null;
    if (escrow_id) {
      const { data: updatedEscrow } = await supabase
        .from("escrows")
        .update({ bridge_id: bridgeRow.id })
        .eq("id", escrow_id)
        .select()
        .maybeSingle();
      linkedEscrow = updatedEscrow || null;
    }

    let txRecord = null;
    let txError = null;
    if (bridgeRow?.id) {
      const amount = Number(req.body?.amount ?? bridgeRow.amount ?? 0);
      const assetCode = req.body?.asset_code || bridgeRow.asset_code || "USDC";
      const { data: txInserted, error: txErr } = await supabase
        .from("transactions")
        .insert({
          bridge_id: bridgeRow.id,
          escrow_id: linkedEscrow?.id || null,
          tx_hash: bridgeRow.tx_hash || null,
          rail: "bridge",
          direction: "outbound",
          amount,
          asset_code: assetCode,
          status: bridgeRow.status || "pending",
          raw_payload: bridgeRow,
        })
        .select()
        .single();
      txRecord = txInserted || null;
      txError = txErr || null;
    }
    return res
      .status(201)
      .json({ ok: true, bridge: bridgeRow, linkedEscrow, transaction: txRecord, txError });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get("/:id", requireSupabase, async (req, res) => {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from("bridges")
      .select("*")
      .eq("id", req.params.id)
      .single();
    if (error) return res.status(404).json({ ok: false, error: error.message });
    return res.json({ ok: true, bridge: data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

/**
 * Link a Supabase bridge record to its real on-chain PurposeVault bridge id.
 *
 * The frontend posts only the transaction hash. The on-chain `bridge_id` is
 * NOT taken from the client: it is read out of the confirmed transaction's own
 * return value. The mapping is written only when the network reports SUCCESS,
 * so a record can never advertise an on-chain bridge that does not exist.
 *
 * A Supabase UUID and a contract u64 are never interchangeable and neither is
 * ever derived from the other.
 *
 * What is PROVEN before a mapping is written:
 *   - the transaction is SUCCESS on the configured network
 *   - it invoked the deployed PurposeVault contract, not some other contract
 *   - it invoked `create_bridge` specifically, not another entrypoint that
 *     also returns a u64 (request_spend does)
 *   - the bridge id comes from that transaction's own return value
 *   - its sender/recipient match this record's intent
 *   - the transaction is not already linked to a different record
 *   - relinking the same transaction is idempotent, and an already-linked
 *     record is never silently overwritten
 *
 * NOT PROVEN — known limitation: possession of the shared PUENTE_API_KEY is
 * the only caller authorization. The key is held by the Next.js server on
 * every browser's behalf, so this endpoint cannot distinguish one user from
 * another. The sender/recipient cross-checks above mean a caller can still
 * only link a transaction whose on-chain sender matches the record, which
 * blocks the practical attack, but it is NOT cryptographic proof that the
 * caller controls that wallet. Doing that properly needs a signed challenge
 * (sign a nonce with the sender key, verify the signature server-side) and
 * per-user auth, which this hackathon build does not have.
 */
router.post("/:id/link-onchain", requireApiAuth, requireSupabase, async (req, res) => {
  try {
    const { tx_hash } = req.body || {};
    if (typeof tx_hash !== "string" || !/^[0-9a-f]{64}$/i.test(tx_hash)) {
      return res
        .status(400)
        .json({ ok: false, error: "tx_hash must be a 64-character hex transaction hash" });
    }

    const supabase = getSupabase();
    const { data: existing, error: readErr } = await supabase
      .from("bridges")
      .select("*")
      .eq("id", req.params.id)
      .single();

    if (readErr) return res.status(404).json({ ok: false, error: readErr.message });

    const currentMeta = existing.metadata || {};
    const alreadyLinkedHash = currentMeta.onchain_tx_hash;
    const alreadyLinkedId = currentMeta.onchain_bridge_id;

    // Idempotent retry: linking the SAME transaction again is a no-op success,
    // so the recovery flow can be retried freely.
    if (alreadyLinkedHash && alreadyLinkedHash.toLowerCase() === tx_hash.toLowerCase()) {
      return res.json({
        ok: true,
        already_linked: true,
        bridge: existing,
        onchain_bridge_id: alreadyLinkedId ?? null,
        tx_hash: alreadyLinkedHash,
      });
    }

    // A linked record is never silently overwritten by an unrelated transaction.
    if (alreadyLinkedHash) {
      return res.status(409).json({
        ok: false,
        error: `This bridge record is already linked to transaction ${alreadyLinkedHash} (on-chain bridge ${alreadyLinkedId}). Refusing to overwrite it with a different transaction.`,
        onchain_bridge_id: alreadyLinkedId ?? null,
        onchain_tx_hash: alreadyLinkedHash,
      });
    }

    // Prove the transaction really is a confirmed create_bridge on OUR
    // contract. Status + a u64 return value alone is not enough: request_spend
    // also returns a u64 and would otherwise be accepted as a bridge id.
    const verified = await purposeVault.verifyCreateBridgeTransaction(tx_hash);
    if (!verified.ok) {
      if (verified.rpc) {
        return res.status(502).json({ ok: false, error: verified.reason });
      }
      // NOT_FOUND / not-yet-confirmed is a retryable conflict; a transaction
      // that is confirmed but simply wrong is unprocessable.
      const retryable = verified.status === "NOT_FOUND" || verified.status === "PENDING";
      return res.status(retryable ? 409 : 422).json({
        ok: false,
        error: verified.reason,
        status: verified.status ?? null,
      });
    }

    // Cross-check the transaction against the intent it is being linked to, so
    // one sender's transaction cannot be attached to another's record.
    const intentSender = existing.sender_address;
    const intentRecipient = existing.recipient_address;

    if (intentSender && verified.sender && intentSender !== verified.sender) {
      return res.status(422).json({
        ok: false,
        error: `That transaction was sent by ${verified.sender}, but this bridge record's sender is ${intentSender}. Refusing to link mismatched records.`,
      });
    }
    if (intentRecipient && verified.recipient && intentRecipient !== verified.recipient) {
      return res.status(422).json({
        ok: false,
        error: `That transaction's recipient is ${verified.recipient}, but this bridge record's recipient is ${intentRecipient}. Refusing to link mismatched records.`,
      });
    }

    // Reject reusing one create_bridge transaction across several records.
    const { data: duplicates } = await supabase
      .from("bridges")
      .select("id")
      .eq("metadata->>onchain_tx_hash", tx_hash);

    if (Array.isArray(duplicates) && duplicates.some((row) => row.id !== req.params.id)) {
      return res.status(409).json({
        ok: false,
        error: `Transaction ${tx_hash} is already linked to a different bridge record.`,
      });
    }

    const metadata = {
      ...currentMeta,
      onchain_bridge_id: verified.bridge_id,
      onchain_tx_hash: tx_hash,
      onchain_contract_id: verified.contract_id,
      onchain_confirmed_ledger: verified.ledger,
      onchain_sender: verified.sender,
      onchain_recipient: verified.recipient,
    };

    const { data: updated, error: updateErr } = await supabase
      .from("bridges")
      .update({ metadata, status: "active" })
      .eq("id", req.params.id)
      .select()
      .single();

    if (updateErr) return res.status(400).json({ ok: false, error: updateErr.message });

    return res.json({
      ok: true,
      already_linked: false,
      bridge: updated,
      onchain_bridge_id: verified.bridge_id,
      tx_hash,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
