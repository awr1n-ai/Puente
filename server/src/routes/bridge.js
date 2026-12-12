const express = require('express');
const { supabase } = require('../config/supabase');
const router = express.Router();
const requireApiAuth = require('../middleware/requireApiAuth');

router.post('/create', requireApiAuth, async (req, res) => {
  try {
    const {
      source_chain = 'stellar-testnet',
      destination_chain = 'stellar-testnet',
      sender_address,
      recipient_address,
      asset_code = 'USDC',
      amount,
      external_ref = null,
      escrow_id = null,
      contract_id = null,
      metadata = {}
    } = req.body || {};

    if (!sender_address || !recipient_address || amount === undefined || amount === null) {
      return res.status(400).json({ ok: false, error: 'sender_address, recipient_address, and amount are required' });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ ok: false, error: 'amount must be a positive number' });
    }

    const mergedMetadata = {
      ...metadata,
      ...(contract_id ? { contract_id } : {}),
      ...(escrow_id ? { escrow_id } : {})
    };

    const { data: bridgeRow, error: bridgeError } = await supabase
      .from('bridges')
      .insert([{
        source_chain,
        destination_chain,
        sender_address,
        recipient_address,
        asset_code,
        amount: numericAmount,
        status: 'pending',
        external_ref,
        metadata: mergedMetadata
      }])
      .select()
      .single();

    if (bridgeError) {
      return res.status(400).json({ ok: false, error: bridgeError.message, details: bridgeError });
    }

    let linkedEscrow = null;
    if (escrow_id) {
      const { data: updatedEscrow } = await supabase
        .from('escrows')
        .update({ bridge_id: bridgeRow.id })
        .eq('id', escrow_id)
        .select()
        .maybeSingle();
      linkedEscrow = updatedEscrow || null;
    }

    let txRecord = null;
    let txError = null;
    if (bridgeRow?.id) {
      const amount = Number(req.body?.amount ?? bridgeRow.amount ?? 0);
      const assetCode = req.body?.asset_code || bridgeRow.asset_code || 'USDC';
      const { data: txInserted, error: txErr } = await supabase
        .from('transactions')
        .insert({
          bridge_id: bridgeRow.id,
          escrow_id: linkedEscrow?.id || null,
          tx_hash: bridgeRow.tx_hash || null,
          rail: 'bridge',
          direction: 'outbound',
          amount,
          asset_code: assetCode,
          status: bridgeRow.status || 'pending',
          raw_payload: bridgeRow
        })
        .select()
        .single();
      txRecord = txInserted || null;
      txError = txErr || null;
    }
    return res.status(201).json({ ok: true, bridge: bridgeRow, linkedEscrow, transaction: txRecord, txError });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { data, error } = await supabase.from('bridges').select('*').eq('id', req.params.id).single();
    if (error) return res.status(404).json({ ok: false, error: error.message });
    return res.json({ ok: true, bridge: data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
