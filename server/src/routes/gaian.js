const express = require("express");
const crypto = require("crypto");

const router = express.Router();

function hasGaianConfig() {
  return Boolean(
    process.env.GAIAN_API_URL &&
    !process.env.GAIAN_API_URL.includes("sandbox.gaian.example") &&
    process.env.GAIAN_API_KEY &&
    !process.env.GAIAN_API_KEY.startsWith("your_"),
  );
}

router.post("/quote", async (req, res) => {
  try {
    const {
      amount,
      currency = "INR",
      asset_code = "USDC",
      recipient_address = null,
    } = req.body || {};
    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ ok: false, error: "amount must be a positive number" });
    }

    if (hasGaianConfig()) {
      const response = await fetch(`${process.env.GAIAN_API_URL.replace(/\/$/, "")}/quote`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.GAIAN_API_KEY}`,
        },
        body: JSON.stringify({ amount: numericAmount, currency, asset_code, recipient_address }),
      });
      const data = await response.json();
      return res
        .status(response.status)
        .json({ ok: response.ok, source: "gaian-api", quote: data });
    }

    const quoteId = `q_${crypto.randomUUID().slice(0, 8)}`;
    const rate = currency === "INR" ? 84.5 : 1;
    return res.status(201).json({
      ok: true,
      source: "sandbox-fallback",
      quote: {
        quote_id: quoteId,
        amount: numericAmount,
        currency,
        asset_code,
        estimated_converted_amount: Number((numericAmount / rate).toFixed(4)),
        expires_in_seconds: 120,
      },
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post("/order", async (req, res) => {
  try {
    const {
      quote_id = null,
      amount,
      currency = "INR",
      asset_code = "USDC",
      recipient_address = null,
    } = req.body || {};
    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ ok: false, error: "amount must be a positive number" });
    }

    if (hasGaianConfig()) {
      const response = await fetch(`${process.env.GAIAN_API_URL.replace(/\/$/, "")}/order`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.GAIAN_API_KEY}`,
        },
        body: JSON.stringify({
          quote_id,
          amount: numericAmount,
          currency,
          asset_code,
          recipient_address,
        }),
      });
      const data = await response.json();
      return res
        .status(response.status)
        .json({ ok: response.ok, source: "gaian-api", order: data });
    }

    const orderId = `ord_${crypto.randomUUID().slice(0, 8)}`;
    const qrPayload = `GAIAN://PAY?order=${orderId}&amount=${numericAmount}&currency=${currency}&asset=${asset_code}`;
    return res.status(201).json({
      ok: true,
      source: "sandbox-fallback",
      order: {
        order_id: orderId,
        quote_id,
        status: "pending_payment",
        amount: numericAmount,
        currency,
        asset_code,
        recipient_address,
        qr_payload: qrPayload,
      },
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
