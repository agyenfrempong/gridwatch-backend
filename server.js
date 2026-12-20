// GridWatch GH - API server entry point
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const initDatabase = require('./db/init');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const app = express();

// Allow the GitHub Pages frontend (and local testing) to call this API.
// CORS_ORIGIN can hold a comma-separated list; "*" allows any origin.
const origins = (process.env.CORS_ORIGIN || '*').split(',').map((o) => o.trim());
app.use(cors({ origin: origins.includes('*') ? '*' : origins }));
app.use(express.json({ limit: '100kb' }));

app.get('/', (req, res) => res.json({ name: 'GridWatch GH API', status: 'running', docs: '/api/health' }));
app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/tips', require('./routes/tips'));
app.use('/api/advisories', require('./routes/advisories'));
app.use('/api/admin', require('./routes/admin'));

app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));

// Catch-all error handler so the server never crashes on a bad request
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.status === 400 ? 'Invalid request.' : 'Something went wrong.' });
});

const PORT = process.env.PORT || 5000;
initDatabase()
  .then(() => app.listen(PORT, () => console.log(`GridWatch API running on port ${PORT}`)))
  .catch((err) => {
    console.error('Failed to set up the database:', err);
    process.exit(1);
  });
