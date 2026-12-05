const { BaseRepository } = require('./BaseRepository');

class ReadingRepository extends BaseRepository {
  create(r) {
    return this.insert(
      `INSERT INTO sensor_readings
       (inspection_id, device_id, mq2_value, mq135_value, mq138_value,
        temperature_c, humidity_pct, latitude, longitude, recorded_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [r.inspection_id, r.device_id, r.mq2_value, r.mq135_value, r.mq138_value,
        r.temperature_c, r.humidity_pct, r.latitude, r.longitude, r.recorded_at]);
  }

  listForInspection(inspectionId, limit = 500) {
    return this.rows(
      `SELECT id, inspection_id, mq2_value, mq135_value, mq138_value, temperature_c, humidity_pct,
              latitude, longitude, recorded_at, received_at
       FROM sensor_readings WHERE inspection_id = ? ORDER BY recorded_at, id LIMIT ?`,
      [inspectionId, limit]);
  }

  averagesForInspection(inspectionId) {
    return this.one(
      `SELECT COUNT(*) AS n,
              AVG(mq2_value) AS mq2_value, AVG(mq135_value) AS mq135_value,
              AVG(mq138_value) AS mq138_value, AVG(temperature_c) AS temperature_c,
              AVG(humidity_pct) AS humidity_pct
       FROM sensor_readings WHERE inspection_id = ?`, [inspectionId]);
  }
}

module.exports = { ReadingRepository };
