const express = require('express');
const router = express.Router();

const SOROBAN_RPC_URL =
  process.env.SOROBAN_RPC_URL || 'https://soroban-testnet.stellar.org';

async function loadStellarSdk() {
  return await import('@stellar/stellar-sdk');
}

router.get('/relayer-info', async (req, res) => {
  try {
    const { Keypair } = await loadStellarSdk();
    const secret = (process.env.RELAYER_SECRET_KEY || '').trim();
    const relayerPublicKey = secret
      ? Keypair.fromSecret(secret).publicKey()
      : null;

    return res.json({
      network: 'TESTNET',
      rpcUrl: SOROBAN_RPC_URL,
      relayerEnabled: Boolean(relayerPublicKey),
      relayEndpointEnabled: process.env.ENABLE_PUBLIC_RELAY === 'true',
      relayerPublicKey,
    });
  } catch (err) {
    return res
      .status(500)
      .json({ error: err.message || 'Failed to load relayer info' });
  }
});

router.post('/relay', async (req, res) => {
  if (process.env.ENABLE_PUBLIC_RELAY !== 'true') {
    return res.status(503).json({
      error:
        'Public transaction relaying is disabled until authentication, rate limiting, and transaction restrictions are configured.',
    });
  }

  const adminKey = (process.env.INTERNAL_API_KEY || '').trim();
  const providedKey = (req.headers['x-api-key'] || '').trim();
  if (!adminKey || providedKey !== adminKey) {
    return res.status(401).json({ error: 'Unauthorized relay request' });
  }

  try {
    const { signedXdr } = req.body || {};
    if (!signedXdr) {
      return res.status(400).json({ error: 'signedXdr is required' });
    }

    const { rpc, TransactionBuilder, Networks, Keypair } =
      await loadStellarSdk();
    const tx = TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET);

    let txToSend = tx;
    const secret = (process.env.RELAYER_SECRET_KEY || '').trim();
    if (secret) {
      const relayerKeypair = Keypair.fromSecret(secret);
      const feeBumpTx = TransactionBuilder.buildFeeBumpTransaction(
        relayerKeypair,
        '100000',
        tx,
        Networks.TESTNET
      );
      feeBumpTx.sign(relayerKeypair);
      txToSend = feeBumpTx;
    }

    const sorobanServer = new rpc.Server(SOROBAN_RPC_URL);
    const sendResponse = await sorobanServer.sendTransaction(txToSend);

    return res.json({
      status: sendResponse.status,
      hash: sendResponse.hash,
      sponsored: Boolean(secret),
    });
  } catch (err) {
    return res
      .status(500)
      .json({ error: err.message || 'Failed to relay transaction' });
  }
});

module.exports = router;