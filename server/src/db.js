import mysql from 'mysql2/promise';
import crypto from 'crypto';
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

export const newToken = (n = 16) => crypto.randomBytes(n).toString('hex').slice(0, n);

/* ------------------------------------------------------------------
   Auto-migration. Runs on every start, is idempotent and NEVER drops data.
   It upgrades a database created with an older schema.sql to the current one.
------------------------------------------------------------------- */
export async function ensureSchema() {
  const log = (m) => console.log('DB migrated:', m);
  try {
    const tables = (await q('SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()')).map((r) => r.t.toLowerCase());
    if (!tables.includes('orders')) { console.warn('Tables not found. Run server/schema.sql first.'); return; }

    const colsOf = async (t) => {
      const rows = await q('SELECT COLUMN_NAME n, CHARACTER_MAXIMUM_LENGTH len, COLUMN_TYPE ct FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [t]);
      return new Map(rows.map((r) => [r.n, r]));
    };
    // add column when missing; returns true when it was just added
    const addCol = async (t, cols, name, ddl) => {
      if (cols.has(name)) return false;
      await q(`ALTER TABLE ${t} ADD COLUMN ${name} ${ddl}`); log(`${t}.${name}`); return true;
    };

    // membership_plans (new table)
    if (!tables.includes('membership_plans')) {
      await q(`CREATE TABLE membership_plans (
        id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(40) NOT NULL, price DECIMAL(10,2) NOT NULL, duration_days INT NOT NULL,
        badge VARCHAR(30) NULL, is_active BOOLEAN NOT NULL DEFAULT TRUE, sort_order INT NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB`);
      log('membership_plans table');
    }
    const [{ c: planCount }] = await q('SELECT COUNT(*) c FROM membership_plans');
    if (!planCount) {
      await q(`INSERT INTO membership_plans (name,price,duration_days,badge,is_active,sort_order) VALUES
        ('1-Month Trial',99,30,'1st-Time Only',1,1),('3-Month Saver',249,90,NULL,1,2),('1-Year Family Shield',999,365,'Best Value',1,3)`);
      log('default membership plans');
    }

    let c = await colsOf('users');
    await addCol('users', c, 'password_hash', 'VARCHAR(100) NULL');
    await addCol('users', c, 'email', 'VARCHAR(120) NULL');
    await addCol('users', c, 'reset_code_hash', 'CHAR(64) NULL');
    await addCol('users', c, 'reset_code_expires', 'DATETIME NULL');
    await addCol('users', c, 'reset_attempts', 'INT NOT NULL DEFAULT 0');

    c = await colsOf('products');
    if (c.get('image_url') && Number(c.get('image_url').len) < 1000) { await q('ALTER TABLE products MODIFY COLUMN image_url VARCHAR(1000) NULL'); log('products.image_url length'); }

    c = await colsOf('reviews');
    if (c.get('customer_phone') && Number(c.get('customer_phone').len) < 20) { await q('ALTER TABLE reviews MODIFY COLUMN customer_phone VARCHAR(20) NOT NULL'); log('reviews.customer_phone length'); }
    await addCol('reviews', c, 'is_admin', 'BOOLEAN NOT NULL DEFAULT FALSE');
    await addCol('reviews', c, 'admin_reply', 'VARCHAR(1000) NULL');
    await addCol('reviews', c, 'replied_at', 'DATETIME NULL');

    c = await colsOf('orders');
    const orderCols = [
      ['coupon_type', "ENUM('FLAT','PERCENT') NULL"], ['coupon_value', 'DECIMAL(10,2) NULL'],
      ['delivery_fee_waived', 'BOOLEAN NOT NULL DEFAULT FALSE'], ['adjustment_amount', 'DECIMAL(10,2) NOT NULL DEFAULT 0'],
      ['membership_plan_id', 'INT NULL'], ['membership_days', 'INT NULL'], ['original_total', 'DECIMAL(10,2) NOT NULL DEFAULT 0'],
      ['payment_status', "ENUM('Pending','Paid','Partial','Refunded') NOT NULL DEFAULT 'Pending'"], ['paid_mode', "ENUM('Cash','UPI','Split') NULL"],
      ['cash_amount', 'DECIMAL(10,2) NOT NULL DEFAULT 0'], ['upi_amount', 'DECIMAL(10,2) NOT NULL DEFAULT 0'], ['utr', 'VARCHAR(40) NULL'],
      ['paid_at', 'DATETIME NULL'], ['bill_token', 'CHAR(16) NULL'], ['idem_key', 'CHAR(36) NULL'],
    ];
    const addedOrder = {};
    for (const [n, ddl] of orderCols) addedOrder[n] = await addCol('orders', c, n, ddl);
    if (addedOrder.idem_key) await q('ALTER TABLE orders ADD UNIQUE INDEX uq_idem (idem_key)').catch(() => {});
    if (addedOrder.original_total) await q('UPDATE orders SET original_total = total_payable');
    if (addedOrder.payment_status) { // history: delivered orders were already settled
      await q(`UPDATE orders SET payment_status='Paid', paid_mode=IF(payment_mode='UPI on Delivery','UPI','Cash'), cash_amount=IF(payment_mode='COD', total_payable, 0), upi_amount=IF(payment_mode='UPI on Delivery', total_payable, 0), paid_at=created_at WHERE order_status='Delivered'`);
    }
    const missing = await q('SELECT id FROM orders WHERE bill_token IS NULL');
    for (const r of missing) await q('UPDATE orders SET bill_token=? WHERE id=?', [newToken(16), r.id]);
    if (missing.length) log(`bill_token for ${missing.length} orders`);

    c = await colsOf('delivery_slots');
    await addCol('delivery_slots', c, 'closed_date', 'DATE NULL');
    await addCol('delivery_slots', c, 'slot_date', 'DATE NULL');   // set = one-day slot, empty = repeats every day

    c = await colsOf('order_items');
    const addedItemStatus = await addCol('order_items', c, 'item_status', "ENUM('Pending','Delivered','Rejected') NOT NULL DEFAULT 'Pending'");
    const addedDQ = await addCol('order_items', c, 'delivered_qty', 'INT NOT NULL DEFAULT 0');
    if (addedDQ) await q(`UPDATE order_items SET delivered_qty = qty`);
    if (addedItemStatus) await q(`UPDATE order_items oi JOIN orders o ON o.id = oi.order_id SET oi.item_status='Delivered' WHERE o.order_status='Delivered'`);

    c = await colsOf('memberships');
    await addCol('memberships', c, 'duration_days', 'INT NULL');
    if (c.get('status') && !String(c.get('status').ct).includes('Pending')) { await q("ALTER TABLE memberships MODIFY COLUMN status ENUM('Pending','Active','Expired','Cancelled') NOT NULL DEFAULT 'Active'"); log('memberships.status Pending'); }

    c = await colsOf('store_settings');
    const addedStatus = await addCol('store_settings', c, 'store_status', "ENUM('Open','Closed','NextSlot') NOT NULL DEFAULT 'Open'");
    if (addedStatus) await q(`UPDATE store_settings SET store_status = IF(is_store_open, 'Open', 'Closed')`);
    await addCol('store_settings', c, 'status_message', 'VARCHAR(200) NULL');
    await addCol('store_settings', c, 'upi_id', 'VARCHAR(80) NULL');
    await addCol('store_settings', c, 'upi_name', 'VARCHAR(80) NULL');
    const addedMin = await addCol('store_settings', c, 'min_order_value', 'DECIMAL(10,2) NOT NULL DEFAULT 149');
    if (addedMin) await q("UPDATE store_settings SET upi_name = COALESCE(upi_name, 'Vertex Health')");
  } catch (e) { console.error('ensureSchema failed (run server/schema.sql manually):', e.message); }
}