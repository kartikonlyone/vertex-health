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

// Idempotent auto-migration: adds columns the code needs if the live DB was created from an older schema.sql
export async function ensureSchema() {
  try {
    const pcols = await q(`SELECT CHARACTER_MAXIMUM_LENGTH len FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'image_url'`);
    if (pcols.length && Number(pcols[0].len) < 1000) { await q('ALTER TABLE products MODIFY COLUMN image_url VARCHAR(1000) NULL'); console.log('DB migrated: products.image_url -> VARCHAR(1000)'); }
    const cols = await q(`SELECT COLUMN_NAME name, CHARACTER_MAXIMUM_LENGTH len FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'reviews'`);
    if (!cols.length) return; // fresh DB without tables yet
    const has = (n) => cols.find((c) => c.name === n);
    const steps = [];
    if (has('customer_phone') && Number(has('customer_phone').len) < 20) steps.push('ALTER TABLE reviews MODIFY COLUMN customer_phone VARCHAR(20) NOT NULL');
    if (!has('is_admin')) steps.push('ALTER TABLE reviews ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT FALSE');
    if (!has('admin_reply')) steps.push('ALTER TABLE reviews ADD COLUMN admin_reply VARCHAR(1000) NULL');
    if (!has('replied_at')) steps.push('ALTER TABLE reviews ADD COLUMN replied_at DATETIME NULL');
    for (const s of steps) { await q(s); console.log('DB migrated:', s); }
  } catch (e) { console.error('ensureSchema failed (run server/migrations/*.sql manually):', e.message); }
}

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