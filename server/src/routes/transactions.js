const express = require('express');
const router = express.Router();
const { supabase } = require('../config/supabase');

router.get('/', async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .limit(limit);
    if (error) return res.status(500).json({ ok: false, error: error.message });
    return res.json({ ok: true, transactions: data || [] });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const payload = req.body || {};
    const { data, error } = await supabase
      .from('transactions')
      .insert(payload)
      .select()
      .single();
    if (error) return res.status(400).json({ ok: false, error: error.message });
    return res.status(201).json({ ok: true, transaction: data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
