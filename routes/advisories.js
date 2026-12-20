// Official safety advisories: everyone can read, only admins publish/edit/delete
const express = require('express');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();
const SEVERITIES = ['Info', 'Warning', 'Urgent'];

// GET /api/advisories?area=
router.get('/', async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.area) {
    params.push(req.query.area.trim());
    where = 'WHERE a.area IS NULL OR LOWER(a.area) = LOWER($1)';
  }
  const { rows } = await db.query(
    `SELECT a.*, u.name AS author FROM advisories a
     LEFT JOIN users u ON u.id = a.created_by
     ${where} ORDER BY a.created_at DESC`,
    params
  );
  res.json(rows);
});

function validAdvisory(body) {
  if (!(body.title || '').trim() || !(body.message || '').trim()) return 'Title and message are required.';
  if (!SEVERITIES.includes(body.severity)) return 'Choose a valid severity.';
  return null;
}

router.post('/', requireAuth, requireAdmin, async (req, res) => {
  const error = validAdvisory(req.body);
  if (error) return res.status(400).json({ error });
  const { rows } = await db.query(
    `INSERT INTO advisories (title, message, area, severity, created_by)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [req.body.title.trim(), req.body.message.trim(), (req.body.area || '').trim() || null, req.body.severity, req.user.id]
  );
  res.status(201).json(rows[0]);
});

router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
  const error = validAdvisory(req.body);
  if (error) return res.status(400).json({ error });
  const { rows } = await db.query(
    `UPDATE advisories SET title = $1, message = $2, area = $3, severity = $4, updated_at = NOW()
     WHERE id = $5 RETURNING *`,
    [req.body.title.trim(), req.body.message.trim(), (req.body.area || '').trim() || null, req.body.severity, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Advisory not found.' });
  res.json(rows[0]);
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  const result = await db.query('DELETE FROM advisories WHERE id = $1', [req.params.id]);
  if (!result.rowCount) return res.status(404).json({ error: 'Advisory not found.' });
  res.json({ message: 'Advisory deleted.' });
});

module.exports = router;
