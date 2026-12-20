// Registration, login and profile routes
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const BACKUP_OPTIONS = ['Inverter', 'Solar', 'Power Bank', 'Generator', 'None'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Never send the password hash back to the browser
const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, role: u.role,
  area: u.area, backup_setup: u.backup_setup, created_at: u.created_at,
});

const makeToken = (u) =>
  jwt.sign({ id: u.id, role: u.role, name: u.name }, process.env.JWT_SECRET, { expiresIn: '7d' });

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    const area = (req.body.area || '').trim() || null;
    const backup = BACKUP_OPTIONS.includes(req.body.backup_setup) ? req.body.backup_setup : 'None';

    if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required.' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });

    const exists = await db.query('SELECT 1 FROM users WHERE email = $1', [email]);
    if (exists.rowCount) return res.status(409).json({ error: 'An account with this email already exists.' });

    const hash = await bcrypt.hash(password, 10);
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash, area, backup_setup)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name, email, hash, area, backup]
    );
    res.status(201).json({ token: makeToken(rows[0]), user: publicUser(rows[0]) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not register. Try again.' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];

    // Same message for wrong email or wrong password (does not reveal which)
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }
    res.json({ token: makeToken(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not log in. Try again.' });
  }
});

// GET /api/auth/me  - current user's profile
router.get('/me', requireAuth, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) return res.status(404).json({ error: 'User not found.' });
  res.json(publicUser(rows[0]));
});

// PUT /api/auth/me  - edit profile (name, area, backup setup, optional new password)
router.put('/me', requireAuth, async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    const area = (req.body.area || '').trim() || null;
    const backup = req.body.backup_setup;
    if (!name) return res.status(400).json({ error: 'Name cannot be empty.' });
    if (!BACKUP_OPTIONS.includes(backup)) return res.status(400).json({ error: 'Choose a valid backup setup.' });

    if (req.body.new_password) {
      if (req.body.new_password.length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters.' });
      const hash = await bcrypt.hash(req.body.new_password, 10);
      await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
    }

    const { rows } = await db.query(
      'UPDATE users SET name = $1, area = $2, backup_setup = $3 WHERE id = $4 RETURNING *',
      [name, area, backup, req.user.id]
    );
    res.json({ user: publicUser(rows[0]), token: makeToken(rows[0]) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update profile.' });
  }
});

module.exports = router;
