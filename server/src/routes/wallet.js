const express = require('express');
async function loadStellarSdk() {
  return await import('@stellar/stellar-sdk');
}
const router = express.Router();

const SOROBAN_RPC_URL = process.env.SOROBAN_RPC_URL || 'https://soroban-testnet.stellar.org';

// POST /api/wallet/relay - Sponsor/submit a signed Soroban XDR (Passkey smart wallet or Freighter)
router.post('/relay', async (req, res) => {
  try {
    const { signedXdr } = req.body;
    if (!signedXdr) {
      return res.status(400).json({ error: 'signedXdr is required' });
    }
const { rpc, TransactionBuilder, Networks, Keypair } = await loadStellarSdk();    const tx = TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET);

    // If a relayer secret key is configured, fee-bump sponsor the transaction
    let txToSend = tx;
    if (process.env.RELAYER_SECRET_KEY) {
      const relayerKeypair = Keypair.fromSecret(process.env.RELAYER_SECRET_KEY);
      const feeBumpTx = TransactionBuilder.buildFeeBumpTransaction(
        relayerKeypair,
        '100000',
        tx,
        Networks.TESTNET
      );
      feeBumpTx.sign(relayerKeypair);
      txToSend = feeBumpTx;
    }

    const sendResponse = await server.sendTransaction(txToSend);
    return res.json({
      status: sendResponse.status,
      hash: sendResponse.hash,
      sponsored: Boolean(process.env.RELAYER_SECRET_KEY),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/wallet/relayer-info - Expose relayer public address & RPC status
router.get('/relayer-info', (req, res) => {
  const relayerPublicKey = process.env.RELAYER_SECRET_KEY
    ? Keypair.fromSecret(process.env.RELAYER_SECRET_KEY).publicKey()
    : null;

  res.json({
    network: 'TESTNET',
    rpcUrl: SOROBAN_RPC_URL,
    relayerEnabled: Boolean(relayerPublicKey),
    relayerPublicKey,
  });
});

module.exports = router;
