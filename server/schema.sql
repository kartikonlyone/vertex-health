-- Vertex Health  |  MySQL 8 / MariaDB 10.5+  schema + demo seed data
-- Run:  mysql -u root -p < schema.sql
CREATE DATABASE IF NOT EXISTS vertex_health CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE vertex_health;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS reviews, stock_alerts, coupons, expenses, memberships, order_items, orders, delivery_slots, products, users, store_settings;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone CHAR(10) NOT NULL UNIQUE,
  address VARCHAR(500) NULL,
  landmark VARCHAR(200) NULL,
  pincode CHAR(6) NULL,
  is_member BOOLEAN NOT NULL DEFAULT FALSE,
  membership_plan VARCHAR(40) NULL,
  membership_expiry DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE products (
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

CREATE TABLE delivery_slots (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slot_label VARCHAR(100) NOT NULL,
  cutoff_time TIME NOT NULL,
  max_orders INT NOT NULL DEFAULT 30,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE orders (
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
  total_cost DECIMAL(10,2) NOT NULL,
  delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  delivery_expense DECIMAL(10,2) NOT NULL DEFAULT 0,
  membership_plan VARCHAR(40) NULL,
  membership_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  member_pricing BOOLEAN NOT NULL DEFAULT FALSE,
  total_payable DECIMAL(10,2) NOT NULL,
  net_profit DECIMAL(10,2) NOT NULL,
  payment_mode ENUM('COD','UPI on Delivery') NOT NULL DEFAULT 'COD',
  order_status ENUM('Pending','Packed','Out for Delivery','Delivered','Cancelled','RTO') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_phone (customer_phone), INDEX idx_status (order_status), INDEX idx_dd (delivery_date, delivery_slot), INDEX idx_created (created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NULL,
  product_name VARCHAR(200) NOT NULL,
  qty INT NOT NULL,
  unit_mrp DECIMAL(10,2) NOT NULL,
  unit_cost_price DECIMAL(10,2) NOT NULL,
  unit_sold_price DECIMAL(10,2) NOT NULL,
  INDEX idx_prod (product_id),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE memberships (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  order_id INT NULL,
  plan_name VARCHAR(40) NOT NULL,
  amount_paid DECIMAL(10,2) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  prev_expiry DATE NULL,
  status ENUM('Active','Expired','Cancelled') NOT NULL DEFAULT 'Active',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE expenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  category ENUM('Delivery','Packaging','Marketing','Misc') NOT NULL DEFAULT 'Misc',
  amount DECIMAL(10,2) NOT NULL,
  expense_date DATE NOT NULL
) ENGINE=InnoDB;

CREATE TABLE coupons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  discount_type ENUM('FLAT','PERCENT') NOT NULL,
  discount_value DECIMAL(10,2) NOT NULL,
  min_order_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expiry_date DATE NULL
) ENGINE=InnoDB;

CREATE TABLE stock_alerts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  customer_phone CHAR(10) NOT NULL,
  is_notified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_alert (product_id, customer_phone),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE reviews (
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

CREATE TABLE store_settings (
  id INT PRIMARY KEY,
  is_store_open BOOLEAN NOT NULL DEFAULT TRUE,
  announcement_text VARCHAR(300) NULL,
  serviceable_pincodes JSON NOT NULL,
  whatsapp_number VARCHAR(15) NOT NULL,
  delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 30,
  free_delivery_min DECIMAL(10,2) NOT NULL DEFAULT 399,
  member_free_delivery_min DECIMAL(10,2) NOT NULL DEFAULT 299,
  delivery_cost_per_order DECIMAL(10,2) NOT NULL DEFAULT 25
) ENGINE=InnoDB;

INSERT INTO store_settings (id,is_store_open,announcement_text,serviceable_pincodes,whatsapp_number,delivery_fee,free_delivery_min,member_free_delivery_min,delivery_cost_per_order)
VALUES (1,TRUE,'Free delivery on orders above Rs 399 | Join VIP from Rs 99 and unlock wholesale prices','["110037","110061","110045","110078","110043"]','919999999999',30,399,299,25);

INSERT INTO delivery_slots (slot_label,cutoff_time,max_orders,is_active) VALUES
 ('Morning (10:00 AM - 12:00 PM)','09:30:00',25,TRUE),
 ('Evening (6:00 PM - 9:00 PM)','17:30:00',30,TRUE);

INSERT INTO coupons (code,discount_type,discount_value,min_order_amount,is_active,expiry_date) VALUES
 ('WELCOME50','FLAT',50,499,TRUE,DATE_ADD(CURDATE(), INTERVAL 180 DAY)),
 ('HEALTH10','PERCENT',10,799,TRUE,DATE_ADD(CURDATE(), INTERVAL 90 DAY));


INSERT INTO products (name,brand,category,image_url,gallery_images,highlights,mrp,cost_price,selling_price,member_price,stock_qty,batch_no,expiry_date,is_active) VALUES
('Cetaphil Gentle Skin Cleanser 125 ml','Cetaphil','Skincare','/img/skincare.svg','[]','["Soap-free, non-comedogenic", "Suitable for dry & sensitive skin", "Dermatologist recommended"]',385,270,327,296,40,'B2401X',DATE_ADD(CURDATE(), INTERVAL 660 DAY),TRUE),
('Minimalist 10% Niacinamide Face Serum 30 ml','Minimalist','Skincare','/img/skincare.svg','[]','["Reduces oiliness & blemishes", "Fragrance-free, vegan", "Suitable for all skin types"]',599,395,509,455,35,'B2402X',DATE_ADD(CURDATE(), INTERVAL 600 DAY),TRUE),
('The Derma Co 1% Hyaluronic Sunscreen SPF 50 PA++++ 50 g','The Derma Co','Skincare','/img/skincare.svg','[]','["Lightweight, no white cast", "Broad-spectrum UVA/UVB", "Non-greasy finish"]',499,324,424,379,28,'B2403X',DATE_ADD(CURDATE(), INTERVAL 540 DAY),TRUE),
('Sebamed Clear Face Cleansing Gel 150 ml','Sebamed','Skincare','/img/skincare.svg','[]','["pH 5.5 skin-friendly formula", "For oily & acne-prone skin", "Dermatologically tested"]',650,468,572,507,18,'B2404X',DATE_ADD(CURDATE(), INTERVAL 720 DAY),TRUE),
('Dot & Key Vitamin C + E Super Bright Moisturizer 60 ml','Dot & Key','Skincare','/img/skincare.svg','[]','["Brightening Vitamin C", "Gel-cream texture", "24-hour hydration"]',495,317,421,371,0,'B2405X',DATE_ADD(CURDATE(), INTERVAL 480 DAY),TRUE),
('Pampers Active Baby Diapers Medium (MD) 76 pcs','Pampers','Baby Care','/img/baby.svg','[]','["Up to 12 hrs dryness", "Wetness indicator", "Soft cotton-like cover"]',1099,835,967,890,22,'B2406X',DATE_ADD(CURDATE(), INTERVAL 900 DAY),TRUE),
('MamyPoko Pants Extra Absorb Large (L) 54 pcs','MamyPoko','Baby Care','/img/baby.svg','[]','["Pant-style easy wear", "Extra absorb channel", "Up to 12 hrs protection"]',899,674,791,728,6,'B2407X',DATE_ADD(CURDATE(), INTERVAL 45 DAY),TRUE),
('Himalaya Gentle Baby Wipes 72 pcs','Himalaya','Baby Care','/img/baby.svg','[]','["Alcohol-free", "With aloe vera & Indian lotus", "Gentle on newborn skin"]',199,143,175,159,60,'B2408X',DATE_ADD(CURDATE(), INTERVAL 720 DAY),TRUE),
('Sebamed Baby Lotion 200 ml','Sebamed','Baby Care','/img/baby.svg','[]','["Soap-free, pH 5.5", "Protects delicate baby skin", "Dermatologically tested"]',575,426,506,466,14,'B2409X',DATE_ADD(CURDATE(), INTERVAL 780 DAY),TRUE),
('Omron HEM-7120 Fully Automatic BP Monitor','Omron','Medical Devices','/img/device.svg','[]','["Fully automatic upper arm", "Irregular heartbeat detection", "60 memory readings"]',2199,1539,1869,1671,9,'B2410X',NULL,TRUE),
('Dr Morepen Gluco One BG-03 Glucometer + 25 Strips','Dr Morepen','Medical Devices','/img/device.svg','[]','["Result in 5 seconds", "Code-free strips", "Includes lancing device"]',1050,651,892,777,12,'B2411X',DATE_ADD(CURDATE(), INTERVAL 420 DAY),TRUE),
('Accu-Chek Active Test Strips 50 pcs','Accu-Chek','Medical Devices','/img/device.svg','[]','["Accurate blood glucose testing", "Small blood sample", "Individually foil wrapped"]',1020,745,898,796,3,'B2412X',DATE_ADD(CURDATE(), INTERVAL 300 DAY),TRUE),
('Dr Trust Digital Thermometer','Dr Trust','Medical Devices','/img/device.svg','[]','["Fast reading in 10 seconds", "Fever beep alarm", "Waterproof tip"]',350,210,287,252,32,'B2413X',NULL,TRUE),
('Flamingo Elastic Knee Support (Medium)','Flamingo','Ortho & Hygiene','/img/ortho.svg','[]','["Breathable stretch fabric", "Reduces knee strain", "Washable & reusable"]',599,359,491,431,15,'B2414X',NULL,TRUE),
('Whisper Ultra Clean XL+ Sanitary Pads 30 pcs','Whisper','Ortho & Hygiene','/img/ortho.svg','[]','["Dry-top cover", "Extra long protection", "Odour lock"]',330,231,271,244,45,'B2415X',DATE_ADD(CURDATE(), INTERVAL 1080 DAY),TRUE),
('Friends Adult Diapers Pants Large 10 pcs','Friends','Ortho & Hygiene','/img/ortho.svg','[]','["Up to 8 hrs protection", "Elastic waist fit", "Odour control"]',799,543,679,599,2,'B2416X',DATE_ADD(CURDATE(), INTERVAL 900 DAY),TRUE),
('Himalaya Ashvagandha Tablets 60 tabs','Himalaya','Wellness','/img/wellness.svg','[]','["Ayurvedic wellness supplement", "Supports stress & stamina", "Wellness product, not a medicine"]',250,185,225,205,25,'B2417X',DATE_ADD(CURDATE(), INTERVAL 540 DAY),TRUE),
('Dettol Antiseptic Liquid 550 ml','Dettol','Wellness','/img/wellness.svg','[]','["Kills 99.9% germs", "Multi-use disinfectant", "Trusted household brand"]',285,214,256,234,5,'B2418X',DATE_ADD(CURDATE(), INTERVAL 840 DAY),TRUE);

INSERT INTO users (name,phone,address,landmark,pincode,is_member,membership_plan,membership_expiry) VALUES
 ('Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',TRUE,'Quarterly',DATE_ADD(CURDATE(), INTERVAL 5 DAY)),
 ('Neha Verma','9810000002','B-45, Dwarka Sector 7','Opp. Apollo Pharmacy','110078',TRUE,'Yearly',DATE_ADD(CURDATE(), INTERVAL 300 DAY)),
 ('Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',FALSE,NULL,NULL);

INSERT INTO memberships (user_id,plan_name,amount_paid,start_date,end_date,status) VALUES
 (1,'Quarterly',399,DATE_SUB(CURDATE(), INTERVAL 85 DAY),DATE_ADD(CURDATE(), INTERVAL 5 DAY),'Active'),
 (2,'Yearly',999,DATE_SUB(CURDATE(), INTERVAL 65 DAY),DATE_ADD(CURDATE(), INTERVAL 300 DAY),'Active');

INSERT INTO orders (order_number,user_id,customer_name,customer_phone,delivery_address,landmark,pincode,delivery_date,delivery_slot,subtotal_mrp,subtotal_selling,discount_amount,coupon_code,total_cost,delivery_fee,delivery_expense,membership_plan,membership_fee,member_pricing,total_payable,net_profit,payment_mode,order_status,created_at) VALUES
('VH000001',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 9 DAY),'Evening (6:00 PM - 9:00 PM)',1697,1289,0,NULL,1114,0,25,NULL,0,1,1289,150,'COD','Delivered',DATE_SUB(NOW(), INTERVAL 10 DAY)),
('VH000002',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 9 DAY),'Evening (6:00 PM - 9:00 PM)',599,509,0,NULL,395,0,25,NULL,0,0,509,89,'UPI on Delivery','Delivered',DATE_SUB(NOW(), INTERVAL 10 DAY)),
('VH000003',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 8 DAY),'Morning (10:00 AM - 12:00 PM)',285,234,0,NULL,214,30,25,NULL,0,1,264,25,'COD','Delivered',DATE_SUB(NOW(), INTERVAL 9 DAY)),
('VH000004',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 7 DAY),'Morning (10:00 AM - 12:00 PM)',1519,1308,0,NULL,1033,0,25,NULL,0,0,1308,250,'UPI on Delivery','Delivered',DATE_SUB(NOW(), INTERVAL 8 DAY)),
('VH000005',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 6 DAY),'Morning (10:00 AM - 12:00 PM)',7246,5629,0,NULL,5216,0,25,NULL,0,1,5629,388,'UPI on Delivery','Delivered',DATE_SUB(NOW(), INTERVAL 7 DAY)),
('VH000006',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 6 DAY),'Evening (6:00 PM - 9:00 PM)',3495,2745,0,NULL,2462,0,25,NULL,0,1,2745,258,'UPI on Delivery','Delivered',DATE_SUB(NOW(), INTERVAL 7 DAY)),
('VH000007',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 5 DAY),'Morning (10:00 AM - 12:00 PM)',3219,2767,0,NULL,2284,0,25,NULL,0,0,2767,458,'COD','Delivered',DATE_SUB(NOW(), INTERVAL 6 DAY)),
('VH000008',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 5 DAY),'Evening (6:00 PM - 9:00 PM)',1848,1583,0,NULL,1271,0,25,NULL,0,0,1583,287,'UPI on Delivery','Delivered',DATE_SUB(NOW(), INTERVAL 6 DAY)),
('VH000009',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 4 DAY),'Morning (10:00 AM - 12:00 PM)',2748,2098,0,NULL,1845,0,25,NULL,0,1,2098,228,'COD','RTO',DATE_SUB(NOW(), INTERVAL 5 DAY)),
('VH000010',2,'Neha Verma','9810000002','B-45, Dwarka Sector 7','Opp. Apollo Pharmacy','110078',DATE_SUB(CURDATE(), INTERVAL 3 DAY),'Evening (6:00 PM - 9:00 PM)',2149,1639,0,NULL,1519,0,25,NULL,0,1,1639,95,'COD','Delivered',DATE_SUB(NOW(), INTERVAL 4 DAY)),
('VH000011',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 3 DAY),'Evening (6:00 PM - 9:00 PM)',5298,4054,0,NULL,3737,0,25,NULL,0,1,4054,292,'COD','Delivered',DATE_SUB(NOW(), INTERVAL 4 DAY)),
('VH000012',2,'Neha Verma','9810000002','B-45, Dwarka Sector 7','Opp. Apollo Pharmacy','110078',DATE_SUB(CURDATE(), INTERVAL 2 DAY),'Morning (10:00 AM - 12:00 PM)',650,507,0,NULL,468,0,25,NULL,0,1,507,14,'COD','Delivered',DATE_SUB(NOW(), INTERVAL 3 DAY)),
('VH000013',2,'Neha Verma','9810000002','B-45, Dwarka Sector 7','Opp. Apollo Pharmacy','110078',DATE_SUB(CURDATE(), INTERVAL 2 DAY),'Evening (6:00 PM - 9:00 PM)',199,159,0,NULL,143,30,25,NULL,0,1,189,21,'UPI on Delivery','Cancelled',DATE_SUB(NOW(), INTERVAL 3 DAY)),
('VH000014',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 1 DAY),'Evening (6:00 PM - 9:00 PM)',925,718,0,NULL,636,0,25,NULL,0,1,718,57,'UPI on Delivery','Delivered',DATE_SUB(NOW(), INTERVAL 2 DAY)),
('VH000015',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 0 DAY),'Morning (10:00 AM - 12:00 PM)',694,596,0,NULL,460,0,25,NULL,0,0,596,111,'COD','Delivered',DATE_SUB(NOW(), INTERVAL 1 DAY)),
('VH000016',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 0 DAY),'Evening (6:00 PM - 9:00 PM)',385,327,0,NULL,270,30,25,NULL,0,0,357,62,'UPI on Delivery','Pending',DATE_SUB(NOW(), INTERVAL 1 DAY));

INSERT INTO order_items (order_id,product_id,product_name,qty,unit_mrp,unit_cost_price,unit_sold_price) VALUES
(1,2,'Minimalist 10% Niacinamide Face Serum 30 ml',2,599,395,455),
(1,3,'The Derma Co 1% Hyaluronic Sunscreen SPF 50 PA++++ 50 g',1,499,324,379),
(2,2,'Minimalist 10% Niacinamide Face Serum 30 ml',1,599,395,509),
(3,18,'Dettol Antiseptic Liquid 550 ml',1,285,214,234),
(4,2,'Minimalist 10% Niacinamide Face Serum 30 ml',1,599,395,509),
(4,13,'Dr Trust Digital Thermometer',1,350,210,287),
(4,18,'Dettol Antiseptic Liquid 550 ml',2,285,214,256),
(5,4,'Sebamed Clear Face Cleansing Gel 150 ml',1,650,468,507),
(5,10,'Omron HEM-7120 Fully Automatic BP Monitor',2,2199,1539,1671),
(5,6,'Pampers Active Baby Diapers Medium (MD) 76 pcs',2,1099,835,890),
(6,3,'The Derma Co 1% Hyaluronic Sunscreen SPF 50 PA++++ 50 g',1,499,324,379),
(6,2,'Minimalist 10% Niacinamide Face Serum 30 ml',2,599,395,455),
(6,7,'MamyPoko Pants Extra Absorb Large (L) 54 pcs',2,899,674,728),
(7,12,'Accu-Chek Active Test Strips 50 pcs',1,1020,745,898),
(7,10,'Omron HEM-7120 Fully Automatic BP Monitor',1,2199,1539,1869),
(8,17,'Himalaya Ashvagandha Tablets 60 tabs',1,250,185,225),
(8,16,'Friends Adult Diapers Pants Large 10 pcs',2,799,543,679),
(9,14,'Flamingo Elastic Knee Support (Medium)',1,599,359,431),
(9,6,'Pampers Active Baby Diapers Medium (MD) 76 pcs',1,1099,835,890),
(9,11,'Dr Morepen Gluco One BG-03 Glucometer + 25 Strips',1,1050,651,777),
(10,12,'Accu-Chek Active Test Strips 50 pcs',1,1020,745,796),
(10,16,'Friends Adult Diapers Pants Large 10 pcs',1,799,543,599),
(10,15,'Whisper Ultra Clean XL+ Sanitary Pads 30 pcs',1,330,231,244),
(11,10,'Omron HEM-7120 Fully Automatic BP Monitor',2,2199,1539,1671),
(11,15,'Whisper Ultra Clean XL+ Sanitary Pads 30 pcs',1,330,231,244),
(11,18,'Dettol Antiseptic Liquid 550 ml',2,285,214,234),
(12,4,'Sebamed Clear Face Cleansing Gel 150 ml',1,650,468,507),
(13,8,'Himalaya Gentle Baby Wipes 72 pcs',1,199,143,159),
(14,13,'Dr Trust Digital Thermometer',1,350,210,252),
(14,9,'Sebamed Baby Lotion 200 ml',1,575,426,466),
(15,8,'Himalaya Gentle Baby Wipes 72 pcs',1,199,143,175),
(15,5,'Dot & Key Vitamin C + E Super Bright Moisturizer 60 ml',1,495,317,421),
(16,1,'Cetaphil Gentle Skin Cleanser 125 ml',1,385,270,327);

INSERT INTO expenses (title,category,amount,expense_date) VALUES
 ('Poly bags & tape',  'Packaging',320,DATE_SUB(CURDATE(), INTERVAL 8 DAY)),
 ('Instagram ads',     'Marketing',500,DATE_SUB(CURDATE(), INTERVAL 5 DAY)),
 ('Printed flyers',    'Marketing',250,DATE_SUB(CURDATE(), INTERVAL 3 DAY)),
 ('Mobile recharge',   'Misc',239,DATE_SUB(CURDATE(), INTERVAL 2 DAY));

INSERT INTO reviews (product_id,user_name,customer_phone,rating,comment,is_verified) VALUES
 (1,'Rohit S.','9810000001',5,'Genuine product, delivered on time. Good price for members.',TRUE),
 (6,'Neha V.','9810000002',4,'Original Pampers, cheaper than local shop.',TRUE);
