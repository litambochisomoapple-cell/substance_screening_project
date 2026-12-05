// src/routes/devices.js - register devices, list them, receive readings
const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { pool } = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');
const { deviceAuth } = require('../middleware/deviceAuth');

const router = express.Router();

// Admin registers a new device. The secret key is shown ONLY ONCE.
router.post('/', verifyToken, requireRole('admin'), async (req, res) => {
  try {
    const { device_uid, name, station_id } = req.body;
    if (!device_uid) return res.status(400).json({ error: 'device_uid is required' });

    const apiKey = crypto.randomBytes(24).toString('hex');
    const hash = await bcrypt.hash(apiKey, 10);

    const [result] = await pool.query(
      'INSERT INTO devices (device_uid, name, api_key_hash, station_id) VALUES (?,?,?,?)',
      [device_uid, name || null, hash, station_id || null]
    );

    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity, entity_id, ip_address) VALUES (?,?,?,?,?)',
      [req.user.id, 'CREATE_DEVICE', 'device', result.insertId, req.ip]
    );

    res.status(201).json({
      id: result.insertId,
      device_uid,
      api_key: apiKey,
      note: 'Save this key now. It will not be shown again.',
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'That device_uid already exists' });
    }
    console.error('Create device error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// Anyone logged in can see the list of devices
router.get('/', verifyToken, async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id, device_uid, name, status, battery_level, last_seen, station_id FROM devices ORDER BY id'
  );
  res.json(rows);
});

// The device sends one sensor reading (needs its secret key)
router.post('/readings', deviceAuth, async (req, res) => {
  try {
    const b = req.body;
    const recordedAt = b.recorded_at ? new Date(b.recorded_at) : new Date();
    if (isNaN(recordedAt.getTime())) {
      return res.status(400).json({ error: 'recorded_at is not a valid date' });
    }

    const [result] = await pool.query(
      `INSERT INTO sensor_readings
       (inspection_id, device_id, mq2_value, mq135_value, mq138_value,
        temperature_c, humidity_pct, latitude, longitude, recorded_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [b.inspection_id || null, req.device.id, b.mq2_value, b.mq135_value, b.mq138_value,
       b.temperature_c, b.humidity_pct, b.latitude || null, b.longitude || null, recordedAt]
    );

    await pool.query(
      'UPDATE devices SET last_seen = NOW(), status = ?, battery_level = ? WHERE id = ?',
      ['online', b.battery_level ?? null, req.device.id]
    );

    // Tell any open dashboard about the new reading
    const io = req.app.get('io');
    if (io) io.emit('reading', { device_uid: req.device.uid, ...b });

    res.status(201).json({ ok: true, reading_id: result.insertId });
  } catch (err) {
    console.error('Reading error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;