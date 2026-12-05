// src/config/db.js - MySQL connection pool
require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'screening_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: 'Z', // JS dates are written and read as UTC
  decimalNumbers: true, // DECIMAL columns (GPS, confidence) arrive as numbers, not strings
});

// Make NOW(), CURDATE() and TIMESTAMP columns use UTC too, so every time the
// API returns is real UTC and the browser shows it in the officer's local time.
pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

// Checks right away if the database is reachable
async function testConnection() {
  try {
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    console.log('[OK] MySQL connected:', process.env.DB_NAME);
  } catch (err) {
    console.error('[FAIL] MySQL connection failed:', err.message);
    process.exit(1);
  }
}

module.exports = { pool, testConnection };
