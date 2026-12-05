// src/services/evidence.js - tamper-evident chain of custody
const crypto = require('crypto');

function computeHash(prev, inspectionId, action, userId, createdAtIso) {
  return crypto.createHash('sha256')
    .update(`${prev || ''}|${inspectionId}|${action}|${userId}|${createdAtIso}`)
    .digest('hex');
}

async function addEvidence(conn, { inspectionId, action, userId, notes, lat, lng }) {
  const [last] = await conn.query(
    'SELECT record_hash FROM evidence_logs WHERE inspection_id = ? ORDER BY id DESC LIMIT 1',
    [inspectionId]
  );
  const prev = last.length ? last[0].record_hash : null;

  const createdAt = new Date();
  createdAt.setMilliseconds(0);   // MySQL DATETIME keeps whole seconds
  const hash = computeHash(prev, inspectionId, action, userId, createdAt.toISOString());

  await conn.query(
    `INSERT INTO evidence_logs
     (inspection_id, action, performed_by, notes, latitude, longitude, previous_hash, record_hash, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [inspectionId, action, userId, notes || null, lat || null, lng || null, prev, hash, createdAt]
  );
  return hash;
}

module.exports = { computeHash, addEvidence };