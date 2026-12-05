// Classifications, alerts, lab results and evidence: the "outcome" tables of an inspection.
const { BaseRepository } = require('./BaseRepository');

class ClassificationRepository extends BaseRepository {
  create(c, conn) {
    return this.insert(
      `INSERT INTO classifications (inspection_id, model_id, label, confidence, response_time_ms)
       VALUES (?,?,?,?,?)`,
      [c.inspection_id, c.model_id, c.label, c.confidence, c.response_time_ms], conn);
  }

  findLatestForInspection(inspectionId) {
    return this.one(
      `SELECT c.*, m.name AS model_name, m.version AS model_version, m.algorithm
       FROM classifications c JOIN ml_models m ON m.id = c.model_id
       WHERE c.inspection_id = ? ORDER BY c.id DESC LIMIT 1`, [inspectionId]);
  }
}

class AlertRepository extends BaseRepository {
  create(a, conn) {
    return this.insert(
      'INSERT INTO alerts (inspection_id, classification_id, severity) VALUES (?,?,?)',
      [a.inspection_id, a.classification_id, a.severity], conn);
  }

  list({ status, limit }) {
    const params = [];
    let where = '';
    if (status === 'open') where = "WHERE a.status IN ('new','escalated')";
    else if (status) { where = 'WHERE a.status = ?'; params.push(status); }
    return this.rows(
      `SELECT a.id, a.inspection_id, a.severity, a.status, a.sms_sent, a.created_at, a.acknowledged_at,
              ack.full_name AS acknowledged_by_name,
              i.inspection_ref, i.item_category, i.item_description, s.name AS station_name,
              c.label, c.confidence
       FROM alerts a
       JOIN inspections i ON i.id = a.inspection_id
       JOIN classifications c ON c.id = a.classification_id
       LEFT JOIN stations s ON s.id = i.station_id
       LEFT JOIN users ack ON ack.id = a.acknowledged_by
       ${where}
       ORDER BY a.id DESC LIMIT ?`, [...params, limit]);
  }

  listForInspection(inspectionId) {
    return this.rows(
      `SELECT a.*, u.full_name AS acknowledged_by_name FROM alerts a
       LEFT JOIN users u ON u.id = a.acknowledged_by
       WHERE a.inspection_id = ? ORDER BY a.id`, [inspectionId]);
  }

  async updateStatus(id, status, userId) {
    const r = await this.rows(
      `UPDATE alerts SET status = ?,
         acknowledged_by = COALESCE(acknowledged_by, ?),
         acknowledged_at = COALESCE(acknowledged_at, NOW())
       WHERE id = ?`, [status, userId, id]);
    return r.affectedRows;
  }
}

class LabResultRepository extends BaseRepository {
  create(l, conn) {
    return this.insert(
      `INSERT INTO lab_results (inspection_id, lab_reference, outcome, substance_class, received_at, entered_by)
       VALUES (?,?,?,?,NOW(),?)`,
      [l.inspection_id, l.lab_reference, l.outcome, l.substance_class, l.entered_by], conn);
  }

  findForInspection(inspectionId) {
    return this.one(
      `SELECT l.*, u.full_name AS entered_by_name FROM lab_results l
       LEFT JOIN users u ON u.id = l.entered_by WHERE l.inspection_id = ?`, [inspectionId]);
  }
}

class EvidenceRepository extends BaseRepository {
  // FOR UPDATE locks the last row so two simultaneous entries cannot share a previous_hash.
  async lastHash(inspectionId, conn) {
    const r = await this.one(
      'SELECT record_hash FROM evidence_logs WHERE inspection_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE',
      [inspectionId], conn);
    return r ? r.record_hash : null;
  }

  create(e, conn) {
    return this.insert(
      `INSERT INTO evidence_logs
       (inspection_id, action, performed_by, notes, latitude, longitude, previous_hash, record_hash, created_at)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [e.inspection_id, e.action, e.performed_by, e.notes, e.latitude, e.longitude,
        e.previous_hash, e.record_hash, e.created_at], conn);
  }

  listForInspection(inspectionId) {
    return this.rows(
      `SELECT e.*, u.full_name AS performed_by_name FROM evidence_logs e
       JOIN users u ON u.id = e.performed_by
       WHERE e.inspection_id = ? ORDER BY e.id`, [inspectionId]);
  }
}

module.exports = { ClassificationRepository, AlertRepository, LabResultRepository, EvidenceRepository };
