-- Vertex Health | MySQL 8 / MariaDB 10.5+ / TiDB  -- clean, SAFE-TO-RE-RUN schema
-- * Creates tables only if they do not exist. It never drops or truncates anything, so your production data stays safe.
-- * Seeds only essentials (settings, slots, plans, coupons) and only when they are missing.
-- * Demo products/orders live in seed-demo.sql (local testing only).
-- Existing databases are upgraded automatically when the API starts (see src/db.js ensureSchema).
CREATE DATABASE IF NOT EXISTS vertex_health CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE vertex_health;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone CHAR(10) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NULL,
  email VARCHAR(120) NULL,
  reset_code_hash CHAR(64) NULL,
  reset_code_expires DATETIME NULL,
  reset_attempts INT NOT NULL DEFAULT 0,
  address VARCHAR(500) NULL,
  landmark VARCHAR(200) NULL,
  pincode CHAR(6) NULL,
  is_member BOOLEAN NOT NULL DEFAULT FALSE,
  membership_plan VARCHAR(40) NULL,
  membership_expiry DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  brand VARCHAR(100) NOT NULL,
  category ENUM('Skincare','Baby Care','Medical Devices','Ortho & Hygiene','Wellness') NOT NULL,
  image_url VARCHAR(1000) NULL,
  gallery_images JSON NULL,
  highlights JSON NULL,
  mrp DECIMAL(10,2) NOT NULL,
  cost_price DECIMAL(10,2) NOT NULL,
  selling_price DECIMAL(10,2) NOT NULL,
  member_price DECIMAL(10,2) NOT NULL,
  stock_qty INT NOT NULL DEFAULT 0,
  batch_no VARCHAR(60) NULL,
  expiry_date DATE NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cat (category), INDEX idx_active (is_active), INDEX idx_expiry (expiry_date),
  CONSTRAINT chk_price CHECK (member_price <= selling_price AND selling_price <= mrp)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS delivery_slots (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slot_label VARCHAR(100) NOT NULL,
  cutoff_time TIME NOT NULL,
  max_orders INT NOT NULL DEFAULT 30,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  closed_date DATE NULL,
  slot_date DATE NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS membership_plans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(40) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  duration_days INT NOT NULL,
  badge VARCHAR(30) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(20) NOT NULL UNIQUE,
  user_id INT NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_phone CHAR(10) NOT NULL,
  delivery_address VARCHAR(500) NOT NULL,
  landmark VARCHAR(200) NULL,
  pincode CHAR(6) NOT NULL,
  delivery_date DATE NOT NULL,
  delivery_slot VARCHAR(100) NOT NULL,
  subtotal_mrp DECIMAL(10,2) NOT NULL,
  subtotal_selling DECIMAL(10,2) NOT NULL,
  discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  coupon_code VARCHAR(40) NULL,
  coupon_type ENUM('FLAT','PERCENT') NULL,
  coupon_value DECIMAL(10,2) NULL,
  total_cost DECIMAL(10,2) NOT NULL,
  delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  delivery_fee_waived BOOLEAN NOT NULL DEFAULT FALSE,
  delivery_expense DECIMAL(10,2) NOT NULL DEFAULT 0,
  adjustment_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  membership_plan_id INT NULL,
  membership_plan VARCHAR(40) NULL,
  membership_days INT NULL,
  membership_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  member_pricing BOOLEAN NOT NULL DEFAULT FALSE,
  original_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  total_payable DECIMAL(10,2) NOT NULL,
  net_profit DECIMAL(10,2) NOT NULL,
  payment_mode ENUM('COD','UPI on Delivery') NOT NULL DEFAULT 'COD',
  payment_status ENUM('Pending','Paid','Partial','Refunded') NOT NULL DEFAULT 'Pending',
  paid_mode ENUM('Cash','UPI','Split') NULL,
  cash_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  upi_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  utr VARCHAR(40) NULL,
  paid_at DATETIME NULL,
  order_status ENUM('Pending','Packed','Out for Delivery','Delivered','Cancelled','RTO') NOT NULL DEFAULT 'Pending',
  bill_token CHAR(16) NULL,
  idem_key CHAR(36) NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_phone (customer_phone), INDEX idx_status (order_status), INDEX idx_dd (delivery_date, delivery_slot), INDEX idx_created (created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NULL,
  product_name VARCHAR(200) NOT NULL,
  qty INT NOT NULL,
  unit_mrp DECIMAL(10,2) NOT NULL,
  unit_cost_price DECIMAL(10,2) NOT NULL,
  unit_sold_price DECIMAL(10,2) NOT NULL,
  item_status ENUM('Pending','Delivered','Rejected') NOT NULL DEFAULT 'Pending',
  delivered_qty INT NOT NULL DEFAULT 0,
  INDEX idx_prod (product_id),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS memberships (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  order_id INT NULL,
  plan_name VARCHAR(40) NOT NULL,
  amount_paid DECIMAL(10,2) NOT NULL,
  duration_days INT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  prev_expiry DATE NULL,
  status ENUM('Pending','Active','Expired','Cancelled') NOT NULL DEFAULT 'Active',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS expenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  category ENUM('Delivery','Packaging','Marketing','Misc') NOT NULL DEFAULT 'Misc',
  amount DECIMAL(10,2) NOT NULL,
  expense_date DATE NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS coupons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  discount_type ENUM('FLAT','PERCENT') NOT NULL,
  discount_value DECIMAL(10,2) NOT NULL,
  min_order_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expiry_date DATE NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_alerts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  customer_phone CHAR(10) NOT NULL,
  is_notified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_alert (product_id, customer_phone),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  user_name VARCHAR(120) NOT NULL,
  customer_phone VARCHAR(20) NOT NULL,
  rating TINYINT NOT NULL,
  comment VARCHAR(1000) NULL,
  is_verified BOOLEAN NOT NULL DEFAULT TRUE,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  admin_reply VARCHAR(1000) NULL,
  replied_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review (product_id, customer_phone),
  CONSTRAINT chk_rating CHECK (rating BETWEEN 1 AND 5),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS store_settings (
  id INT PRIMARY KEY,
  is_store_open BOOLEAN NOT NULL DEFAULT TRUE,
  store_status ENUM('Open','Closed','NextSlot') NOT NULL DEFAULT 'Open',
  status_message VARCHAR(200) NULL,
  announcement_text VARCHAR(300) NULL,
  serviceable_pincodes JSON NOT NULL,
  whatsapp_number VARCHAR(15) NOT NULL,
  upi_id VARCHAR(80) NULL,
  upi_name VARCHAR(80) NULL,
  delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 30,
  free_delivery_min DECIMAL(10,2) NOT NULL DEFAULT 399,
  member_free_delivery_min DECIMAL(10,2) NOT NULL DEFAULT 299,
  min_order_value DECIMAL(10,2) NOT NULL DEFAULT 149,
  delivery_cost_per_order DECIMAL(10,2) NOT NULL DEFAULT 25
) ENGINE=InnoDB;

-- ---------- essential seed data (only inserted when missing) ----------
INSERT IGNORE INTO store_settings (id,is_store_open,store_status,announcement_text,serviceable_pincodes,whatsapp_number,upi_id,upi_name,delivery_fee,free_delivery_min,member_free_delivery_min,min_order_value,delivery_cost_per_order)
VALUES (1,TRUE,'Open','Free delivery on orders above Rs 399 | Join VIP from Rs 99 and unlock member prices','["110037","110061","110045","110078","110043"]','919999999999',NULL,'Vertex Health',30,399,299,149,25);

INSERT INTO delivery_slots (slot_label,cutoff_time,max_orders,is_active)
SELECT * FROM (SELECT 'Morning (10:00 AM - 12:00 PM)' a, '09:30:00' b, 25 c, 1 d UNION ALL SELECT 'Evening (6:00 PM - 9:00 PM)', '17:30:00', 30, 1) t
WHERE NOT EXISTS (SELECT 1 FROM delivery_slots);

INSERT INTO membership_plans (name,price,duration_days,badge,is_active,sort_order)
SELECT * FROM (SELECT '1-Month Trial' a, 99 b, 30 c, '1st-Time Only' d, 1 e, 1 f UNION ALL SELECT '3-Month Saver', 249, 90, NULL, 1, 2 UNION ALL SELECT '1-Year Family Shield', 999, 365, 'Best Value', 1, 3) t
WHERE NOT EXISTS (SELECT 1 FROM membership_plans);

INSERT IGNORE INTO coupons (code,discount_type,discount_value,min_order_amount,is_active,expiry_date) VALUES
 ('WELCOME50','FLAT',50,499,TRUE,DATE_ADD(CURDATE(), INTERVAL 180 DAY)),
 ('HEALTH10','PERCENT',10,799,TRUE,DATE_ADD(CURDATE(), INTERVAL 90 DAY));
