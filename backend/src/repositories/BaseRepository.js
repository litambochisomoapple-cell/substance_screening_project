// src/repositories/BaseRepository.js
// Every repository only talks to the database (Single Responsibility).
// Each method accepts an optional `conn` so a service can run it inside a transaction.
class BaseRepository {
  constructor(db) {
    this.db = db;
  }

  async rows(sql, params = [], conn) {
    const [result] = await (conn || this.db).query(sql, params);
    return result;
  }

  async one(sql, params = [], conn) {
    const result = await this.rows(sql, params, conn);
    return result[0] || null;
  }

  async insert(sql, params = [], conn) {
    const result = await this.rows(sql, params, conn);
    return result.insertId;
  }

  // Builds "SET a = ?, b = ?" from an object, keeping only whitelisted columns.
  static updateClause(fields, allowed) {
    const cols = Object.keys(fields).filter((k) => allowed.includes(k) && fields[k] !== undefined);
    return {
      sql: cols.map((c) => `${c} = ?`).join(', '),
      params: cols.map((c) => fields[c]),
      empty: cols.length === 0,
    };
  }
}

module.exports = { BaseRepository };
