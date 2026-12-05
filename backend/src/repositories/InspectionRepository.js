const { BaseRepository } = require('./BaseRepository');

// FROM clause shared by the list and its count, so filters behave identically.
const LIST_FROM = `
  FROM inspections i
  JOIN devices d ON d.id = i.device_id
  JOIN users u ON u.id = i.officer_id
  LEFT JOIN stations s ON s.id = i.station_id
  LEFT JOIN classifications c ON c.id =
    (SELECT MAX(c2.id) FROM classifications c2 WHERE c2.inspection_id = i.id)
  LEFT JOIN lab_results l ON l.inspection_id = i.id`;

function buildWhere(f) {
  const where = [];
  const params = [];
  const add = (sql, ...p) => { where.push(sql); params.push(...p); };

  if (f.status) add('i.status = ?', f.status);
  if (f.category) add('i.item_category = ?', f.category);
  if (f.station_id) add('i.station_id = ?', f.station_id);
  if (f.device_uid) add('d.device_uid = ?', f.device_uid);
  if (f.label === 'pending') add('c.id IS NULL');
  else if (f.label) add('c.label = ?', f.label);
  if (f.from) add('i.started_at >= ?', f.from);
  if (f.to) add('i.started_at < DATE_ADD(?, INTERVAL 1 DAY)', f.to);
  if (f.q) add('(i.inspection_ref LIKE ? OR i.item_description LIKE ?)', `%${f.q}%`, `%${f.q}%`);

  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

class InspectionRepository extends BaseRepository {
  async list(filters, { pageSize, offset }) {
    const w = buildWhere(filters);
    const rows = await this.rows(
      `SELECT i.id, i.inspection_ref, i.item_category, i.item_description, i.status,
              i.started_at, i.ended_at, i.latitude, i.longitude,
              i.station_id, s.name AS station_name, d.device_uid, u.full_name AS officer_name,
              c.label, c.confidence, l.outcome AS lab_outcome
       ${LIST_FROM} ${w.sql}
       ORDER BY i.id DESC LIMIT ? OFFSET ?`,
      [...w.params, pageSize, offset]);
    const count = await this.one(`SELECT COUNT(*) AS n ${LIST_FROM} ${w.sql}`, w.params);
    return { rows, total: Number(count.n) };
  }

  findById(id, conn) {
    return this.one(
      'SELECT id, device_id, officer_id, station_id, status, latitude, longitude FROM inspections WHERE id = ?',
      [id], conn);
  }

  findDetail(id) {
    return this.one(
      `SELECT i.*, d.device_uid, d.name AS device_name, u.full_name AS officer_name,
              s.name AS station_name
       FROM inspections i
       JOIN devices d ON d.id = i.device_id
       JOIN users u ON u.id = i.officer_id
       LEFT JOIN stations s ON s.id = i.station_id
       WHERE i.id = ?`, [id]);
  }

  findActiveForDevice(deviceId) {
    return this.one(
      `SELECT id, inspection_ref FROM inspections
       WHERE device_id = ? AND status = 'in_progress' ORDER BY id DESC LIMIT 1`, [deviceId]);
  }

  async lastRefWithPrefix(prefix) {
    const r = await this.one(
      'SELECT inspection_ref FROM inspections WHERE inspection_ref LIKE ? ORDER BY inspection_ref DESC LIMIT 1',
      [`${prefix}%`]);
    return r ? r.inspection_ref : null;
  }

  create(x) {
    return this.insert(
      `INSERT INTO inspections
       (inspection_ref, device_id, officer_id, station_id, item_category, item_description, latitude, longitude)
       VALUES (?,?,?,?,?,?,?,?)`,
      [x.inspection_ref, x.device_id, x.officer_id, x.station_id, x.item_category,
        x.item_description, x.latitude, x.longitude]);
  }

  setStatus(id, status, conn) {
    return this.rows(
      'UPDATE inspections SET status = ?, ended_at = NOW() WHERE id = ?', [status, id], conn);
  }

  // Points for the map: recent inspections that have coordinates.
  mapPoints(limit) {
    return this.rows(
      `SELECT i.id, i.inspection_ref, i.item_category, i.status, i.started_at,
              i.latitude, i.longitude, s.name AS station_name, c.label, c.confidence
       ${LIST_FROM}
       WHERE i.latitude IS NOT NULL AND i.longitude IS NOT NULL
       ORDER BY i.id DESC LIMIT ?`, [limit]);
  }
}

module.exports = { InspectionRepository };
