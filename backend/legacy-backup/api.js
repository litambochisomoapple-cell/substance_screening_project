// src/routes/api.js - alerts, lab results, evidence check, stats, model evaluation
const express = require('express');
const { pool } = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');
const { addEvidence, computeHash } = require('../services/evidence');

const router = express.Router();

// Catches any crash inside a route and answers with a clean error
const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error('API error:', err.message);
    res.status(500).json({ error: 'Server error' });
  });

const ACTIONS = ['screened', 'sample_collected', 'sent_to_lab', 'lab_result_received', 'released', 'closed'];

// ---------------- ALERTS ----------------
router.get('/alerts', verifyToken, wrap(async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.status) { where = 'WHERE a.status = ?'; params.push(req.query.status); }
  const [rows] = await pool.query(
    `SELECT a.id, a.inspection_id, a.severity, a.status, a.created_at, a.acknowledged_at,
            i.inspection_ref, i.item_category, c.label, c.confidence
     FROM alerts a
     JOIN inspections i ON i.id = a.inspection_id
     JOIN classifications c ON c.id = a.classification_id
     ${where}
     ORDER BY a.id DESC LIMIT 100`, params);
  res.json(rows);
}));

router.patch('/alerts/:id', verifyToken, requireRole('admin', 'supervisor'), wrap(async (req, res) => {
  const { status } = req.body;
  if (!['acknowledged', 'escalated', 'closed'].includes(status)) {
    return res.status(400).json({ error: 'status must be acknowledged, escalated or closed' });
  }
  const id = Number(req.params.id);
  const [r] = await pool.query(
    `UPDATE alerts SET status = ?,
       acknowledged_by = COALESCE(acknowledged_by, ?),
       acknowledged_at = COALESCE(acknowledged_at, NOW())
     WHERE id = ?`, [status, req.user.id, id]);
  if (!r.affectedRows) return res.status(404).json({ error: 'Alert not found' });
  await pool.query(
    'INSERT INTO audit_logs (user_id, action, entity, entity_id, ip_address) VALUES (?,?,?,?,?)',
    [req.user.id, 'ALERT_' + status.toUpperCase(), 'alert', id, req.ip]);
  res.json({ id, status });
}));

// ---------------- LAB RESULT (ground truth) ----------------
router.post('/inspections/:id/lab-result', verifyToken, requireRole('admin', 'supervisor'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const { outcome, lab_reference, substance_class } = req.body;
  if (!['positive', 'negative', 'inconclusive'].includes(outcome)) {
    return res.status(400).json({ error: 'outcome must be positive, negative or inconclusive' });
  }
  const [insp] = await pool.query('SELECT id FROM inspections WHERE id = ?', [id]);
  if (!insp.length) return res.status(404).json({ error: 'Inspection not found' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO lab_results (inspection_id, lab_reference, outcome, substance_class, received_at, entered_by)
       VALUES (?,?,?,?,NOW(),?)`,
      [id, lab_reference || null, outcome, substance_class || null, req.user.id]);
    await addEvidence(conn, {
      inspectionId: id, action: 'lab_result_received', userId: req.user.id,
      notes: `Lab outcome: ${outcome}`,
    });
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'A lab result already exists for this inspection' });
    }
    throw err;
  } finally {
    conn.release();
  }
  res.status(201).json({ inspection_id: id, outcome });
}));

// ---------------- EVIDENCE ----------------
router.post('/inspections/:id/evidence', verifyToken, requireRole('admin', 'supervisor', 'officer'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const { action, notes } = req.body;
  if (!ACTIONS.includes(action)) {
    return res.status(400).json({ error: 'action must be one of: ' + ACTIONS.join(', ') });
  }
  const [insp] = await pool.query('SELECT id FROM inspections WHERE id = ?', [id]);
  if (!insp.length) return res.status(404).json({ error: 'Inspection not found' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await addEvidence(conn, { inspectionId: id, action, userId: req.user.id, notes });
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  res.status(201).json({ inspection_id: id, action });
}));

// Recomputes the whole hash chain and says where it breaks
router.get('/evidence/:id/verify', verifyToken, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query(
    'SELECT * FROM evidence_logs WHERE inspection_id = ? ORDER BY id', [id]);
  if (!rows.length) return res.status(404).json({ error: 'No evidence records for this inspection' });

  let prev = null;
  let brokenAt = null;
  let reason = null;
  for (const row of rows) {
    if ((row.previous_hash || null) !== prev) {
      brokenAt = row.id; reason = 'previous_hash does not match the earlier record'; break;
    }
    const expected = computeHash(
      prev, row.inspection_id, row.action, row.performed_by, new Date(row.created_at).toISOString());
    if (expected !== row.record_hash) {
      brokenAt = row.id; reason = 'record contents were changed'; break;
    }
    prev = row.record_hash;
  }
  res.json({
    inspection_id: id,
    entries: rows.length,
    valid: brokenAt === null,
    broken_at_record: brokenAt,
    reason,
  });
}));

// ---------------- STATS ----------------
router.get('/stats/overview', verifyToken, wrap(async (req, res) => {
  const [[today]] = await pool.query(
    'SELECT COUNT(*) AS n FROM inspections WHERE DATE(started_at) = CURDATE()');
  const [[susp]] = await pool.query(
    "SELECT COUNT(*) AS n FROM classifications WHERE label = 'suspicious' AND DATE(created_at) = CURDATE()");
  const [[openAlerts]] = await pool.query("SELECT COUNT(*) AS n FROM alerts WHERE status = 'new'");
  const [[online]] = await pool.query("SELECT COUNT(*) AS n FROM devices WHERE status = 'online'");
  const [perDay] = await pool.query(
    `SELECT DATE(started_at) AS day, COUNT(*) AS n FROM inspections
     WHERE started_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
     GROUP BY DATE(started_at) ORDER BY day`);
  const [perCategory] = await pool.query(
    'SELECT item_category, COUNT(*) AS n FROM inspections GROUP BY item_category');
  const [recentAlerts] = await pool.query(
    `SELECT a.id, a.severity, a.status, a.created_at, i.inspection_ref
     FROM alerts a JOIN inspections i ON i.id = a.inspection_id
     ORDER BY a.id DESC LIMIT 5`);
  res.json({
    inspections_today: today.n,
    suspicious_today: susp.n,
    open_alerts: openAlerts.n,
    devices_online: online.n,
    inspections_per_day: perDay,
    inspections_per_category: perCategory,
    recent_alerts: recentAlerts,
  });
}));

// ---------------- MODEL EVALUATION (Objective 5) ----------------
router.get('/models/evaluation', verifyToken, wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM v_model_evaluation');
  const [models] = await pool.query(
    `SELECT id, name, version, algorithm, accuracy, precision_score, recall_score,
            f1_score, false_positive_rate, training_samples, is_active
     FROM ml_models ORDER BY id`);

  const div = (a, b) => (b ? Number((a / b).toFixed(4)) : null);
  const evaluation = rows.map((r) => {
    const tp = Number(r.true_positives), fp = Number(r.false_positives);
    const tn = Number(r.true_negatives), fn = Number(r.false_negatives);
    const total = tp + fp + tn + fn;
    const precision = div(tp, tp + fp);
    const recall = div(tp, tp + fn);
    return {
      model_id: r.model_id, name: r.name, version: r.version,
      samples: total, tp, fp, tn, fn,
      accuracy: div(tp + tn, total),
      precision, recall,
      f1: precision && recall ? Number(((2 * precision * recall) / (precision + recall)).toFixed(4)) : null,
      false_positive_rate: div(fp, fp + tn),
      avg_response_ms: r.avg_response_ms,
    };
  });
  res.json({ evaluation, models });
}));

module.exports = router;