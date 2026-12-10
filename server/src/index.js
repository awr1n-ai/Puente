require('dotenv').config();
const express = require('express');
const cors = require('cors');
const walletRouter = require('./routes/wallet');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'Puente Backend', timestamp: new Date().toISOString() });
});

app.use('/api/wallet', walletRouter);

app.listen(PORT, () => {
  console.log('Server running on http://localhost:' + PORT);
});
