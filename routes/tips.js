// Safety & Energy-Saving Tips: browse, filter, bookmark (users) and manage (admins)
const express = require('express');
const db = require('../db');
const { requireAuth, optionalAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();
const CATEGORIES = ['Surge Protection', 'Load Management', 'Battery Care', 'Generator Safety', 'Energy Saving'];

// GET /api/tips?category=&q=&bookmarked=true
router.get('/', optionalAuth, async (req, res) => {
  try {
    const params = [req.user?.id || 0];
    const where = [];
    if (CATEGORIES.includes(req.query.category)) {
      params.push(req.query.category);
      where.push(`t.category = $${params.length}`);
    }
    if (req.query.q) {
      params.push(`%${req.query.q.trim()}%`);
      where.push(`(t.title ILIKE $${params.length} OR t.content ILIKE $${params.length})`);
    }
    if (req.query.bookmarked === 'true') {
      where.push('EXISTS (SELECT 1 FROM bookmarks b WHERE b.tip_id = t.id AND b.user_id = $1)');
    }
    const { rows } = await db.query(
      `SELECT t.*,
              EXISTS (SELECT 1 FROM bookmarks b WHERE b.tip_id = t.id AND b.user_id = $1) AS bookmarked,
              (SELECT COUNT(*)::int FROM bookmarks b WHERE b.tip_id = t.id) AS bookmark_count
       FROM tips t
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY t.category, t.title`,
      params
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load tips.' });
  }
});

router.get('/categories', (req, res) => res.json(CATEGORIES));

// POST /api/tips/:id/bookmark - toggle bookmark
router.post('/:id/bookmark', requireAuth, async (req, res) => {
  const tip = await db.query('SELECT id FROM tips WHERE id = $1', [req.params.id]);
  if (!tip.rowCount) return res.status(404).json({ error: 'Tip not found.' });

  const removed = await db.query('DELETE FROM bookmarks WHERE user_id = $1 AND tip_id = $2', [req.user.id, req.params.id]);
  if (!removed.rowCount) {
    await db.query('INSERT INTO bookmarks (user_id, tip_id) VALUES ($1, $2)', [req.user.id, req.params.id]);
  }
  res.json({ bookmarked: !removed.rowCount });
});

// ---- Admin management ----
function validTip(body) {
  const title = (body.title || '').trim();
  const content = (body.content || '').trim();
  if (!title || !content) return 'Title and content are required.';
  if (!CATEGORIES.includes(body.category)) return 'Choose a valid category.';
  return null;
}

router.post('/', requireAuth, requireAdmin, async (req, res) => {
  const error = validTip(req.body);
  if (error) return res.status(400).json({ error });
  const { rows } = await db.query(
    'INSERT INTO tips (title, category, content, created_by) VALUES ($1, $2, $3, $4) RETURNING *',
    [req.body.title.trim(), req.body.category, req.body.content.trim(), req.user.id]
  );
  res.status(201).json(rows[0]);
});

router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
  const error = validTip(req.body);
  if (error) return res.status(400).json({ error });
  const { rows } = await db.query(
    `UPDATE tips SET title = $1, category = $2, content = $3, updated_at = NOW()
     WHERE id = $4 RETURNING *`,
    [req.body.title.trim(), req.body.category, req.body.content.trim(), req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Tip not found.' });
  res.json(rows[0]);
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  const result = await db.query('DELETE FROM tips WHERE id = $1', [req.params.id]);
  if (!result.rowCount) return res.status(404).json({ error: 'Tip not found.' });
  res.json({ message: 'Tip deleted.' });
});

module.exports = router;
