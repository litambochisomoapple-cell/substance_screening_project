// src/routes/inspections.js - start, complete, list, detail
const express = require('express');
const { pool } = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');
const { predict } = require('../services/mlClient');
const { addEvidence } = require('../services/evidence');

const router = express.Router();
const CATEGORIES = ['cosmetic', 'food', 'beverage', 'pharmaceutical', 'other'];

function severityFor(confidence) {
  if (confidence > 0.85) return 'high';
  if (confidence > 0.65) return 'medium';
  return 'low';
}

// List the latest inspections
router.get('/', verifyToken, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT i.id, i.inspection_ref, i.item_category, i.status, i.started_at,
            c.label, c.confidence
     FROM inspections i
     LEFT JOIN classifications c ON c.inspection_id = i.id
     ORDER BY i.id DESC LIMIT 200`
  );
  res.json(rows);
});

// Start an inspection
router.post('/start', verifyToken, requireRole('admin', 'supervisor', 'officer'), async (req, res) => {
  try {
    const { device_uid, item_category, item_description, latitude, longitude } = req.body;
    if (!device_uid || !CATEGORIES.includes(item_category)) {
      return res.status(400).json({ error: 'device_uid and a valid item_category are required' });
    }

    const [devs] = await pool.query('SELECT id, station_id FROM devices WHERE device_uid = ?', [device_uid]);
    if (!devs.length) return res.status(404).json({ error: 'Unknown device' });
    const device = devs[0];

    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const prefix = `INS-${day}-`;
    const [cnt] = await pool.query(
      'SELECT COUNT(*) AS n FROM inspections WHERE inspection_ref LIKE ?', [prefix + '%']);
    const ref = prefix + String(cnt[0].n + 1).padStart(4, '0');

    const [result] = await pool.query(
      `INSERT INTO inspections
       (inspection_ref, device_id, officer_id, station_id, item_category, item_description, latitude, longitude)
       VALUES (?,?,?,?,?,?,?,?)`,
      [ref, device.id, req.user.id, device.station_id, item_category,
       item_description || null, latitude || null, longitude || null]
    );

    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity, entity_id, ip_address) VALUES (?,?,?,?,?)',
      [req.user.id, 'START_INSPECTION', 'inspection', result.insertId, req.ip]
    );

    res.status(201).json({ id: result.insertId, inspection_ref: ref, status: 'in_progress' });
  } catch (err) {
    console.error('Start inspection error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Complete an inspection: ask the brain, save everything in ONE transaction
router.post('/:id/complete', verifyToken, requireRole('admin', 'supervisor', 'officer'), async (req, res) => {
  const id = Number(req.params.id);
  try {
    const [rows] = await pool.query(
      'SELECT id, status, latitude, longitude FROM inspections WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Inspection not found' });
    const insp = rows[0];
    if (insp.status !== 'in_progress') {
      return res.status(400).json({ error: 'Inspection is not in progress' });
    }

    // Average all the readings of this inspection
    const [avg] = await pool.query(
      `SELECT COUNT(*) AS n,
              AVG(mq2_value) AS mq2_value, AVG(mq135_value) AS mq135_value,
              AVG(mq138_value) AS mq138_value, AVG(temperature_c) AS temperature_c,
              AVG(humidity_pct) AS humidity_pct
       FROM sensor_readings WHERE inspection_id = ?`, [id]);
    if (!avg[0].n) {
      return res.status(400).json({ error: 'No readings were received for this inspection' });
    }
    const features = {
      mq2_value: Number(avg[0].mq2_value),
      mq135_value: Number(avg[0].mq135_value),
      mq138_value: Number(avg[0].mq138_value),
      temperature_c: Number(avg[0].temperature_c),
      humidity_pct: Number(avg[0].humidity_pct),
    };

    // Ask the Python brain
    let verdict;
    try {
      verdict = await predict(features);
    } catch (e) {
      console.error('ML service error:', e.message);
      return res.status(503).json({ error: 'ML service is not reachable. Is it running on port 8000?' });
    }

    const [models] = await pool.query(
      'SELECT id FROM ml_models WHERE is_active = 1 ORDER BY id DESC LIMIT 1');
    if (!models.length) return res.status(500).json({ error: 'No active ML model in the database' });

    // Save everything together, or nothing
    const conn = await pool.getConnection();
    let alertId = null;
    let severity = null;
    try {
      await conn.beginTransaction();

      const [c] = await conn.query(
        `INSERT INTO classifications (inspection_id, model_id, label, confidence, response_time_ms)
         VALUES (?,?,?,?,?)`,
        [id, models[0].id, verdict.label, verdict.confidence, verdict.responseTimeMs]);

      await conn.query(
        "UPDATE inspections SET status = 'completed', ended_at = NOW() WHERE id = ?", [id]);

      if (verdict.label === 'suspicious') {
        severity = severityFor(verdict.confidence);
        const [a] = await conn.query(
          'INSERT INTO alerts (inspection_id, classification_id, severity) VALUES (?,?,?)',
          [id, c.insertId, severity]);
        alertId = a.insertId;
      }

      await addEvidence(conn, {
        inspectionId: id,
        action: 'screened',
        userId: req.user.id,
        notes: `Screened: ${verdict.label} (confidence ${verdict.confidence})`,
        lat: insp.latitude,
        lng: insp.longitude,
      });

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    // Tell every open dashboard (after the save succeeded)
    if (alertId) {
      const io = req.app.get('io');
      if (io) {
        io.emit('new_alert', {
          alert_id: alertId, inspection_id: id, severity,
          label: verdict.label, confidence: verdict.confidence,
        });
      }
    }

    res.json({
      inspection_id: id,
      label: verdict.label,
      confidence: verdict.confidence,
      severity,
      alert_id: alertId,
      response_time_ms: verdict.responseTimeMs,
      readings_used: avg[0].n,
    });
  } catch (err) {
    console.error('Complete inspection error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Full detail of one inspection
router.get('/:id', verifyToken, async (req, res) => {
  const id = Number(req.params.id);
  const [insp] = await pool.query(
    `SELECT i.*, d.device_uid, u.full_name AS officer_name
     FROM inspections i
     JOIN devices d ON d.id = i.device_id
     JOIN users u ON u.id = i.officer_id
     WHERE i.id = ?`, [id]);
  if (!insp.length) return res.status(404).json({ error: 'Inspection not found' });

  const [readings] = await pool.query(
    'SELECT * FROM sensor_readings WHERE inspection_id = ? ORDER BY recorded_at LIMIT 200', [id]);
  const [classifications] = await pool.query(
    'SELECT * FROM classifications WHERE inspection_id = ?', [id]);
  const [alerts] = await pool.query('SELECT * FROM alerts WHERE inspection_id = ?', [id]);
  const [evidence] = await pool.query(
    'SELECT * FROM evidence_logs WHERE inspection_id = ? ORDER BY id', [id]);
  const [lab] = await pool.query('SELECT * FROM lab_results WHERE inspection_id = ?', [id]);

  res.json({
    inspection: insp[0],
    readings,
    classification: classifications[0] || null,
    alerts,
    evidence,
    lab_result: lab[0] || null,
  });
});

module.exports = router;