const { BaseRepository } = require('./BaseRepository');

// A device counts as online if it sent something in the last 2 minutes,
// so a device that is switched off shows "offline" without any extra job.
const LIVE_STATUS = `CASE
  WHEN d.status = 'maintenance' THEN 'maintenance'
  WHEN d.last_seen >= NOW() - INTERVAL 2 MINUTE THEN 'online'
  ELSE 'offline' END`;

class DeviceRepository extends BaseRepository {
  list() {
    return this.rows(
      `SELECT d.id, d.device_uid, d.name, d.firmware_version, ${LIVE_STATUS} AS status,
              d.battery_level, d.last_seen, d.station_id, s.name AS station_name,
              d.assigned_officer_id, u.full_name AS officer_name, d.created_at,
              (SELECT i.id FROM inspections i
                WHERE i.device_id = d.id AND i.status = 'in_progress'
                ORDER BY i.id DESC LIMIT 1) AS active_inspection_id
       FROM devices d
       LEFT JOIN stations s ON s.id = d.station_id
       LEFT JOIN users u ON u.id = d.assigned_officer_id
       ORDER BY d.id DESC`);
  }

  findByUid(uid) {
    return this.one(
      `SELECT d.id, d.device_uid, d.station_id, d.api_key_hash, ${LIVE_STATUS} AS status
       FROM devices d WHERE d.device_uid = ?`, [uid]);
  }

  findById(id) {
    return this.one(`SELECT d.id, d.device_uid, d.name, ${LIVE_STATUS} AS status FROM devices d WHERE d.id = ?`, [id]);
  }

  create(d) {
    return this.insert(
      `INSERT INTO devices (device_uid, name, api_key_hash, firmware_version, station_id, assigned_officer_id)
       VALUES (?,?,?,?,?,?)`,
      [d.device_uid, d.name, d.api_key_hash, d.firmware_version, d.station_id, d.assigned_officer_id]);
  }

  async update(id, fields) {
    const set = BaseRepository.updateClause(fields,
      ['name', 'station_id', 'assigned_officer_id', 'status', 'firmware_version', 'api_key_hash']);
    if (set.empty) return 0;
    const r = await this.rows(`UPDATE devices SET ${set.sql} WHERE id = ?`, [...set.params, id]);
    return r.affectedRows;
  }

  heartbeat(id, batteryLevel) {
    return this.rows(
      `UPDATE devices SET last_seen = NOW(),
         status = IF(status = 'maintenance', 'maintenance', 'online'),
         battery_level = COALESCE(?, battery_level)
       WHERE id = ?`, [batteryLevel, id]);
  }

  async countOnline() {
    const r = await this.one(
      `SELECT COUNT(*) AS n FROM devices d WHERE ${LIVE_STATUS} = 'online'`);
    return Number(r.n);
  }
}

module.exports = { DeviceRepository };
