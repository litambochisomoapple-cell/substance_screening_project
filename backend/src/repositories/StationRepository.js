const { BaseRepository } = require('./BaseRepository');

class StationRepository extends BaseRepository {
  list() {
    return this.rows(
      `SELECT s.id, s.name, s.station_type, s.province, s.latitude, s.longitude,
              (SELECT COUNT(*) FROM inspections i WHERE i.station_id = s.id) AS inspections
       FROM stations s ORDER BY s.name`);
  }

  findById(id) {
    return this.one('SELECT id, name, latitude, longitude FROM stations WHERE id = ?', [id]);
  }
}

module.exports = { StationRepository };
