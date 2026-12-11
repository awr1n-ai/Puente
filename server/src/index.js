require('dotenv').config();
const express = require('express');
const cors = require('cors');
const walletRouter = require('./routes/wallet');
const escrowRouter = require('./routes/escrow');
const bridgeRouter = require('./routes/bridge');
const gaianRouter = require('./routes/gaian');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'Puente Backend', timestamp: new Date().toISOString() });
});

app.use('/api/wallet', walletRouter);
app.use('/api/escrow', escrowRouter);
app.use('/api/bridge', bridgeRouter);
app.use('/api/gaian', gaianRouter);
const transactionsRouter = require('./routes/transactions');
app.use('/api/transactions', transactionsRouter);

app.listen(PORT, () => {
  console.log('server running on http://localhost:' + PORT);
});
