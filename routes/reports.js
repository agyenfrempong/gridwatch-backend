// Outage & power status reports: CRUD, search/filter, confirmations, area summary
const express = require('express');
const db = require('../db');
const { requireAuth, optionalAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();
const STATUSES = ['Power On', 'Outage', 'Low Voltage'];
const CONFIRM_WINDOW_HOURS = 24; // only recent reports can be confirmed

// Shared SELECT that adds reporter name, confirmation count and "did I confirm it"
const REPORT_SELECT = `
  SELECT r.*, u.name AS reporter_name,
         (SELECT COUNT(*)::int FROM report_confirmations c WHERE c.report_id = r.id) AS confirmations,
         EXISTS (SELECT 1 FROM report_confirmations c WHERE c.report_id = r.id AND c.user_id = $1) AS confirmed_by_me
  FROM reports r
  JOIN users u ON u.id = r.user_id`;

// GET /api/reports?area=&status=&hours=&q=&sort=newest|confirmed&verified=true
router.get('/', optionalAuth, async (req, res) => {
  try {
    const params = [req.user?.id || 0];
    const where = [];

    if (req.query.area) {
      params.push(`%${req.query.area.trim()}%`);
      where.push(`r.area ILIKE $${params.length}`);
    }
    if (STATUSES.includes(req.query.status)) {
      params.push(req.query.status);
      where.push(`r.status = $${params.length}`);
    }
    const hours = parseInt(req.query.hours, 10);
    if (hours > 0) {
      params.push(hours);
      where.push(`r.created_at >= NOW() - ($${params.length} || ' hours')::interval`);
    }
    if (req.query.q) {
      params.push(`%${req.query.q.trim()}%`);
      where.push(`(r.area ILIKE $${params.length} OR r.notes ILIKE $${params.length})`);
    }
    if (req.query.verified === 'true') where.push('r.is_verified = TRUE');
    if (req.query.mine === 'true' && req.user) where.push(`r.user_id = $1`);

    const order = req.query.sort === 'confirmed'
      ? 'confirmations DESC, r.created_at DESC'
      : 'r.created_at DESC';

    const sql = `${REPORT_SELECT}
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY ${order}
      LIMIT 200`;
    const { rows } = await db.query(sql, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load reports.' });
  }
});

// GET /api/reports/areas - list of areas that have reports (for filter dropdowns)
router.get('/areas', async (req, res) => {
  const { rows } = await db.query(
    'SELECT area, COUNT(*)::int AS reports FROM reports GROUP BY area ORDER BY area'
  );
  res.json(rows);
});

// GET /api/reports/summary?area=East Legon - recent picture for one area (last 24h)
router.get('/summary', optionalAuth, async (req, res) => {
  try {
    const area = (req.query.area || '').trim();
    if (!area) return res.status(400).json({ error: 'Choose an area.' });

    const counts = await db.query(
      `SELECT status, COUNT(*)::int AS count
       FROM reports
       WHERE LOWER(area) = LOWER($1) AND created_at >= NOW() - INTERVAL '24 hours'
       GROUP BY status`,
      [area]
    );
    const latest = await db.query(
      `${REPORT_SELECT}
       WHERE LOWER(r.area) = LOWER($2)
       ORDER BY r.created_at DESC LIMIT 5`,
      [req.user?.id || 0, area]
    );
    const advisories = await db.query(
      `SELECT * FROM advisories
       WHERE area IS NULL OR LOWER(area) = LOWER($1)
       ORDER BY created_at DESC LIMIT 5`,
      [area]
    );

    const byStatus = { 'Power On': 0, Outage: 0, 'Low Voltage': 0 };
    counts.rows.forEach((r) => { byStatus[r.status] = r.count; });

    res.json({
      area,
      last24h: byStatus,
      total24h: byStatus['Power On'] + byStatus.Outage + byStatus['Low Voltage'],
      currentStatus: latest.rows[0]?.status || 'No reports yet',
      lastUpdated: latest.rows[0]?.created_at || null,
      recentReports: latest.rows,
      advisories: advisories.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load summary.' });
  }
});

// POST /api/reports - create a report (logged-in users)
router.post('/', requireAuth, async (req, res) => {
  try {
    const area = (req.body.area || '').trim();
    const { status } = req.body;
    if (!area) return res.status(400).json({ error: 'Area is required.' });
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Choose a valid status.' });

    const { rows } = await db.query(
      `INSERT INTO reports (user_id, area, status, estimated_duration, notes)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.user.id, area, status, (req.body.estimated_duration || '').trim() || null, (req.body.notes || '').trim() || null]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not post report.' });
  }
});

// Helper: load a report and check the current user owns it (or is admin)
async function loadOwnedReport(req, res) {
  const { rows } = await db.query('SELECT * FROM reports WHERE id = $1', [req.params.id]);
  const report = rows[0];
  if (!report) { res.status(404).json({ error: 'Report not found.' }); return null; }
  if (report.user_id !== req.user.id && req.user.role !== 'admin') {
    res.status(403).json({ error: 'You can only change your own reports.' });
    return null;
  }
  return report;
}

// PUT /api/reports/:id - edit (owner or admin)
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const report = await loadOwnedReport(req, res);
    if (!report) return;
    const area = (req.body.area || '').trim();
    if (!area) return res.status(400).json({ error: 'Area is required.' });
    if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Choose a valid status.' });

    const { rows } = await db.query(
      `UPDATE reports SET area = $1, status = $2, estimated_duration = $3, notes = $4
       WHERE id = $5 RETURNING *`,
      [area, req.body.status, (req.body.estimated_duration || '').trim() || null, (req.body.notes || '').trim() || null, report.id]
    );
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update report.' });
  }
});

// DELETE /api/reports/:id - delete (owner or admin; admins use this to remove spam)
router.delete('/:id', requireAuth, async (req, res) => {
  const report = await loadOwnedReport(req, res);
  if (!report) return;
  await db.query('DELETE FROM reports WHERE id = $1', [report.id]);
  res.json({ message: 'Report deleted.' });
});

// POST /api/reports/:id/confirm - toggle "I can confirm this"
router.post('/:id/confirm', requireAuth, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT *, created_at >= NOW() - ($2 || ' hours')::interval AS is_recent
       FROM reports WHERE id = $1`,
      [req.params.id, CONFIRM_WINDOW_HOURS]
    );
    const report = rows[0];
    if (!report) return res.status(404).json({ error: 'Report not found.' });
    if (report.user_id === req.user.id) return res.status(400).json({ error: 'You cannot confirm your own report.' });
    if (!report.is_recent) return res.status(400).json({ error: 'Only reports from the last 24 hours can be confirmed.' });

    const removed = await db.query(
      'DELETE FROM report_confirmations WHERE user_id = $1 AND report_id = $2',
      [req.user.id, report.id]
    );
    if (!removed.rowCount) {
      await db.query('INSERT INTO report_confirmations (user_id, report_id) VALUES ($1, $2)', [req.user.id, report.id]);
    }
    const count = await db.query('SELECT COUNT(*)::int AS n FROM report_confirmations WHERE report_id = $1', [report.id]);
    res.json({ confirmed: !removed.rowCount, confirmations: count.rows[0].n });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not confirm report.' });
  }
});

// PATCH /api/reports/:id/verify - admin marks a report verified / unverified
router.patch('/:id/verify', requireAuth, requireAdmin, async (req, res) => {
  const value = req.body.is_verified !== false;
  const { rows } = await db.query(
    'UPDATE reports SET is_verified = $1 WHERE id = $2 RETURNING *',
    [value, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Report not found.' });
  res.json(rows[0]);
});

module.exports = router;
