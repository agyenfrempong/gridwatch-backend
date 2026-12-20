// Admin-only: platform metrics and user management
const express = require('express');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireAdmin); // every route below is admin-only

// GET /api/admin/metrics
router.get('/metrics', async (req, res) => {
  try {
    const [totals, activeAreas, byStatus, topAreas] = await Promise.all([
      db.query(`SELECT
        (SELECT COUNT(*)::int FROM reports)                                    AS total_reports,
        (SELECT COUNT(*)::int FROM reports WHERE created_at >= NOW() - INTERVAL '24 hours') AS reports_24h,
        (SELECT COUNT(*)::int FROM reports WHERE is_verified)                  AS verified_reports,
        (SELECT COUNT(*)::int FROM users)                                      AS registered_users,
        (SELECT COUNT(*)::int FROM users WHERE role = 'admin')                 AS admins,
        (SELECT COUNT(*)::int FROM report_confirmations)                       AS total_confirmations,
        (SELECT COUNT(*)::int FROM tips)                                       AS total_tips,
        (SELECT COUNT(*)::int FROM advisories)                                 AS total_advisories`),
      // An area counts as an "active outage area" if its most recent report
      // in the last 24 hours says Outage or Low Voltage.
      db.query(`SELECT area, status, created_at FROM (
                  SELECT DISTINCT ON (LOWER(area)) area, status, created_at
                  FROM reports
                  WHERE created_at >= NOW() - INTERVAL '24 hours'
                  ORDER BY LOWER(area), created_at DESC
                ) latest
                WHERE status IN ('Outage', 'Low Voltage')
                ORDER BY created_at DESC`),
      db.query(`SELECT status, COUNT(*)::int AS count FROM reports GROUP BY status`),
      db.query(`SELECT area, COUNT(*)::int AS count FROM reports GROUP BY area ORDER BY count DESC LIMIT 5`),
    ]);

    res.json({
      ...totals.rows[0],
      active_outage_areas: activeAreas.rowCount,
      active_outage_list: activeAreas.rows,
      reports_by_status: byStatus.rows,
      top_areas: topAreas.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load metrics.' });
  }
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
  const { rows } = await db.query(
    `SELECT u.id, u.name, u.email, u.role, u.area, u.backup_setup, u.created_at,
            (SELECT COUNT(*)::int FROM reports r WHERE r.user_id = u.id) AS report_count
     FROM users u ORDER BY u.created_at DESC`
  );
  res.json(rows);
});

// PATCH /api/admin/users/:id/role  { role: 'admin' | 'user' }
router.patch('/users/:id/role', async (req, res) => {
  const { role } = req.body;
  if (!['user', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
  if (Number(req.params.id) === req.user.id) return res.status(400).json({ error: 'You cannot change your own role.' });
  const { rows } = await db.query(
    'UPDATE users SET role = $1 WHERE id = $2 RETURNING id, name, email, role',
    [role, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'User not found.' });
  res.json(rows[0]);
});

module.exports = router;
