// Read-mostly repositories: dashboard statistics, ML models, audit trail.
const { BaseRepository } = require('./BaseRepository');

class StatsRepository extends BaseRepository {
  async counters() {
    const r = await this.one(
      `SELECT
         (SELECT COUNT(*) FROM inspections WHERE DATE(started_at) = CURDATE()) AS inspections_today,
         (SELECT COUNT(*) FROM classifications WHERE label = 'suspicious' AND DATE(created_at) = CURDATE()) AS suspicious_today,
         (SELECT COUNT(*) FROM alerts WHERE status IN ('new','escalated')) AS open_alerts,
         (SELECT COUNT(*) FROM inspections) AS total_inspections,
         (SELECT COUNT(*) FROM inspections WHERE status = 'in_progress') AS in_progress,
         (SELECT COUNT(*) FROM inspections i
            JOIN classifications c ON c.inspection_id = i.id AND c.label = 'suspicious'
            LEFT JOIN lab_results l ON l.inspection_id = i.id
           WHERE l.id IS NULL) AS awaiting_lab`);
    return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)]));
  }

  perDay(days) {
    return this.rows(
      `SELECT DATE_FORMAT(i.started_at, '%Y-%m-%d') AS day,
              COUNT(*) AS total,
              CAST(COALESCE(SUM(c.label = 'suspicious'), 0) AS UNSIGNED) AS suspicious,
              CAST(COALESCE(SUM(c.label = 'normal'), 0) AS UNSIGNED) AS normal
       FROM inspections i
       LEFT JOIN classifications c ON c.inspection_id = i.id
       WHERE i.started_at >= CURDATE() - INTERVAL ? DAY
       GROUP BY day ORDER BY day`, [days - 1]);
  }

  perCategory() {
    return this.rows(
      'SELECT item_category, COUNT(*) AS n FROM inspections GROUP BY item_category ORDER BY n DESC');
  }

  perStation() {
    return this.rows(
      `SELECT s.name AS station, COUNT(i.id) AS total,
              CAST(COALESCE(SUM(c.label = 'suspicious'), 0) AS UNSIGNED) AS suspicious
       FROM stations s
       LEFT JOIN inspections i ON i.station_id = s.id
       LEFT JOIN classifications c ON c.inspection_id = i.id
       GROUP BY s.id, s.name ORDER BY total DESC`);
  }

  recentAlerts(limit) {
    return this.rows(
      `SELECT a.id, a.inspection_id, a.severity, a.status, a.created_at, i.inspection_ref, c.confidence
       FROM alerts a
       JOIN inspections i ON i.id = a.inspection_id
       JOIN classifications c ON c.id = a.classification_id
       ORDER BY a.id DESC LIMIT ?`, [limit]);
  }
}

class ModelRepository extends BaseRepository {
  findActive() {
    return this.one('SELECT * FROM ml_models WHERE is_active = 1 ORDER BY id DESC LIMIT 1');
  }

  list() {
    return this.rows(
      `SELECT id, name, version, algorithm, accuracy, precision_score, recall_score,
              f1_score, false_positive_rate, training_samples, file_path, is_active, trained_at
       FROM ml_models ORDER BY id`);
  }

  evaluation() {
    return this.rows('SELECT * FROM v_model_evaluation');
  }

  async updateMetrics(id, m) {
    const set = BaseRepository.updateClause(m, ['algorithm', 'accuracy', 'precision_score',
      'recall_score', 'f1_score', 'false_positive_rate', 'training_samples', 'file_path']);
    if (set.empty) return 0;
    const r = await this.rows(
      `UPDATE ml_models SET ${set.sql}, trained_at = NOW() WHERE id = ?`, [...set.params, id]);
    return r.affectedRows;
  }
}

class AuditRepository extends BaseRepository {
  create(a) {
    return this.insert(
      'INSERT INTO audit_logs (user_id, action, entity, entity_id, ip_address) VALUES (?,?,?,?,?)',
      [a.user_id, a.action, a.entity, a.entity_id, a.ip_address]);
  }

  async list({ pageSize, offset }) {
    const rows = await this.rows(
      `SELECT a.id, a.action, a.entity, a.entity_id, a.ip_address, a.created_at,
              u.full_name AS user_name, u.role AS user_role
       FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
       ORDER BY a.id DESC LIMIT ? OFFSET ?`, [pageSize, offset]);
    const count = await this.one('SELECT COUNT(*) AS n FROM audit_logs');
    return { rows, total: Number(count.n) };
  }
}

module.exports = { StatsRepository, ModelRepository, AuditRepository };
