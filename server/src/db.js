import mysql from 'mysql2/promise';
import 'dotenv/config';

const useSSL = process.env.DB_SSL === 'true' || Number(process.env.DB_PORT) === 4000;

export const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'vertex_health',
  ssl: useSSL ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,       // DATE/TIME come back as plain strings (no timezone surprises)
  decimalNumbers: true,    // DECIMAL -> JS numbers
  timezone: '+05:30',
});

// Run all connections in IST so CURDATE()/NOW() match the store's local time
pool.on('connection', (c) => c.query("SET time_zone = '+05:30'"));

export const q = async (sql, params = []) => (await pool.query(sql, params))[0];

export async function tx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const res = await fn(conn);
    await conn.commit();
    return res;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}