const { BaseRepository } = require('./BaseRepository');

const PUBLIC_COLS = `u.id, u.service_number, u.full_name, u.email, u.phone, u.role, u.station_id,
  u.is_active, u.last_login, u.created_at, s.name AS station_name`;

class UserRepository extends BaseRepository {
  findActiveByEmail(email) {
    return this.one(
      `SELECT id, full_name, email, role, station_id, password_hash
       FROM users WHERE email = ? AND is_active = 1`, [email]);
  }

  findById(id) {
    return this.one(
      `SELECT ${PUBLIC_COLS} FROM users u LEFT JOIN stations s ON s.id = u.station_id WHERE u.id = ?`, [id]);
  }

  findPasswordHash(id) {
    return this.one('SELECT password_hash FROM users WHERE id = ?', [id]);
  }

  list() {
    return this.rows(
      `SELECT ${PUBLIC_COLS} FROM users u LEFT JOIN stations s ON s.id = u.station_id ORDER BY u.full_name`);
  }

  create(u) {
    return this.insert(
      `INSERT INTO users (service_number, full_name, email, phone, password_hash, role, station_id)
       VALUES (?,?,?,?,?,?,?)`,
      [u.service_number, u.full_name, u.email, u.phone, u.password_hash, u.role, u.station_id]);
  }

  async update(id, fields) {
    const set = BaseRepository.updateClause(fields,
      ['full_name', 'phone', 'role', 'station_id', 'is_active', 'password_hash']);
    if (set.empty) return 0;
    const r = await this.rows(`UPDATE users SET ${set.sql} WHERE id = ?`, [...set.params, id]);
    return r.affectedRows;
  }

  touchLastLogin(id) {
    return this.rows('UPDATE users SET last_login = NOW() WHERE id = ?', [id]);
  }
}

module.exports = { UserRepository };
