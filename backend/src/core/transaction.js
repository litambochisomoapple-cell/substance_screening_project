// src/core/transaction.js - run several queries as one all-or-nothing unit.
function createTransactionRunner(pool) {
  return async function withTransaction(work) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await work(conn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  };
}

module.exports = { createTransactionRunner };
