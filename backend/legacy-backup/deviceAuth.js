// src/middleware/deviceAuth.js - checks a device's secret key
const bcrypt = require('bcrypt');
const { pool } = require('../config/db');

async function deviceAuth(req, res, next) {
  try {
    const key = req.headers['x-device-key'];
    const uid = req.body && req.body.device_uid;
    if (!key || !uid) {
      return res.status(401).json({ error: 'Missing X-Device-Key header or device_uid' });
    }

    const [rows] = await pool.query(
      'SELECT id, api_key_hash FROM devices WHERE device_uid = ?',
      [uid]
    );
    const device = rows[0];
    if (!device) return res.status(401).json({ error: 'Unknown device' });

    const ok = await bcrypt.compare(key, device.api_key_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid device key' });

    req.device = { id: device.id, uid };
    next();
  } catch (err) {
    console.error('deviceAuth error:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
}

module.exports = { deviceAuth };