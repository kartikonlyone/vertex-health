-- DEMO DATA for local testing ONLY. Run once on an EMPTY database (after schema.sql). Do NOT run on production.
USE vertex_health;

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
 ('Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',TRUE,'3-Month Saver',DATE_ADD(CURDATE(), INTERVAL 5 DAY)),
 ('Neha Verma','9810000002','B-45, Dwarka Sector 7','Opp. Apollo Pharmacy','110078',TRUE,'1-Year Family Shield',DATE_ADD(CURDATE(), INTERVAL 300 DAY)),
 ('Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',FALSE,NULL,NULL);

INSERT INTO memberships (user_id,plan_name,amount_paid,duration_days,start_date,end_date,status) VALUES
 (1,'3-Month Saver',249,90,DATE_SUB(CURDATE(), INTERVAL 85 DAY),DATE_ADD(CURDATE(), INTERVAL 5 DAY),'Active'),
 (2,'1-Year Family Shield',999,365,DATE_SUB(CURDATE(), INTERVAL 65 DAY),DATE_ADD(CURDATE(), INTERVAL 300 DAY),'Active');

INSERT INTO orders (order_number,user_id,customer_name,customer_phone,delivery_address,landmark,pincode,delivery_date,delivery_slot,subtotal_mrp,subtotal_selling,discount_amount,total_cost,delivery_fee,delivery_expense,member_pricing,original_total,total_payable,net_profit,payment_mode,payment_status,paid_mode,cash_amount,upi_amount,paid_at,order_status,bill_token,created_at) VALUES
('VH000001',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 9 DAY),'Morning (10:00 AM - 12:00 PM)',910,767,0,647,0,25,0,767,767,95,'COD','Paid','UPI',0,767,DATE_SUB(NOW(), INTERVAL 10 DAY),'Delivered','lg2tjf8cz2ka7edc',DATE_SUB(NOW(), INTERVAL 10 DAY)),
('VH000002',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 9 DAY),'Evening (6:00 PM - 9:00 PM)',2095,1561,0,1383,0,25,1,1561,1561,153,'COD','Paid','UPI',0,1561,DATE_SUB(NOW(), INTERVAL 10 DAY),'Delivered','5af3r09fquo6sbeg',DATE_SUB(NOW(), INTERVAL 10 DAY)),
('VH000003',2,'Neha Verma','9810000002','B-45, Dwarka Sector 7','Opp. Apollo Pharmacy','110078',DATE_SUB(CURDATE(), INTERVAL 8 DAY),'Morning (10:00 AM - 12:00 PM)',1383,1054,0,918,0,25,1,1054,1054,111,'COD','Paid','Cash',1054,0,DATE_SUB(NOW(), INTERVAL 9 DAY),'Delivered','d4yz0emrvftva0hi',DATE_SUB(NOW(), INTERVAL 9 DAY)),
('VH000004',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 7 DAY),'Evening (6:00 PM - 9:00 PM)',330,244,0,231,30,25,1,274,274,18,'COD','Paid','Cash',274,0,DATE_SUB(NOW(), INTERVAL 8 DAY),'Delivered','26mi0yhz0nartbnl',DATE_SUB(NOW(), INTERVAL 8 DAY)),
('VH000005',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 6 DAY),'Morning (10:00 AM - 12:00 PM)',899,728,0,674,0,25,1,728,728,29,'UPI on Delivery','Paid','Cash',728,0,DATE_SUB(NOW(), INTERVAL 7 DAY),'Delivered','vsyeefnpaxx3i4iy',DATE_SUB(NOW(), INTERVAL 7 DAY)),
('VH000006',2,'Neha Verma','9810000002','B-45, Dwarka Sector 7','Opp. Apollo Pharmacy','110078',DATE_SUB(CURDATE(), INTERVAL 5 DAY),'Evening (6:00 PM - 9:00 PM)',398,318,0,286,0,25,1,318,318,7,'COD','Paid','Cash',318,0,DATE_SUB(NOW(), INTERVAL 6 DAY),'Delivered','9my4f0dggc6qpzq0',DATE_SUB(NOW(), INTERVAL 6 DAY)),
('VH000007',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 4 DAY),'Morning (10:00 AM - 12:00 PM)',499,424,0,324,0,25,0,424,424,75,'COD','Paid','UPI',0,424,DATE_SUB(NOW(), INTERVAL 5 DAY),'Delivered','9ernnber02pdclsx',DATE_SUB(NOW(), INTERVAL 5 DAY)),
('VH000008',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 4 DAY),'Evening (6:00 PM - 9:00 PM)',1155,859,0,779,0,25,1,859,859,55,'COD','Paid','Cash',859,0,DATE_SUB(NOW(), INTERVAL 5 DAY),'Delivered','b4wtcbe4etuiee28',DATE_SUB(NOW(), INTERVAL 5 DAY)),
('VH000009',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 3 DAY),'Evening (6:00 PM - 9:00 PM)',3615,3103,0,2364,0,25,0,3103,3103,714,'COD','Pending',NULL,0,0,NULL,'RTO','0b5ayyaeffhq0vy3',DATE_SUB(NOW(), INTERVAL 4 DAY)),
('VH000010',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 2 DAY),'Evening (6:00 PM - 9:00 PM)',500,450,0,370,0,25,0,450,450,55,'COD','Paid','UPI',0,450,DATE_SUB(NOW(), INTERVAL 3 DAY),'Delivered','f4boh55qaxtjm7kv',DATE_SUB(NOW(), INTERVAL 3 DAY)),
('VH000011',2,'Neha Verma','9810000002','B-45, Dwarka Sector 7','Opp. Apollo Pharmacy','110078',DATE_SUB(CURDATE(), INTERVAL 2 DAY),'Evening (6:00 PM - 9:00 PM)',1050,777,0,651,0,25,1,777,777,101,'UPI on Delivery','Paid','Cash',777,0,DATE_SUB(NOW(), INTERVAL 3 DAY),'Delivered','1mnyounii5wcerkh',DATE_SUB(NOW(), INTERVAL 3 DAY)),
('VH000012',2,'Neha Verma','9810000002','B-45, Dwarka Sector 7','Opp. Apollo Pharmacy','110078',DATE_SUB(CURDATE(), INTERVAL 1 DAY),'Morning (10:00 AM - 12:00 PM)',599,431,0,359,0,25,1,431,431,47,'UPI on Delivery','Paid','UPI',0,431,DATE_SUB(NOW(), INTERVAL 2 DAY),'Delivered','2uecrcrwtbiz3mbr',DATE_SUB(NOW(), INTERVAL 2 DAY)),
('VH000013',1,'Rohit Sharma','9810000001','H-12, Gali 4, Mahipalpur','Near Metro Pillar 214','110037',DATE_SUB(CURDATE(), INTERVAL 1 DAY),'Morning (10:00 AM - 12:00 PM)',650,507,0,468,0,25,1,507,507,14,'COD','Pending',NULL,0,0,NULL,'Cancelled','8xemm4qla48clorw',DATE_SUB(NOW(), INTERVAL 2 DAY)),
('VH000014',3,'Amit Singh','9810000003','22, Paharganj Main Bazar','Near Imperial Cinema','110055',DATE_SUB(CURDATE(), INTERVAL 0 DAY),'Morning (10:00 AM - 12:00 PM)',499,424,0,324,0,25,0,424,424,75,'UPI on Delivery','Paid','Cash',424,0,DATE_SUB(NOW(), INTERVAL 1 DAY),'Delivered','23may96v3unghnpy',DATE_SUB(NOW(), INTERVAL 1 DAY)),
('VH000015',2,'Neha Verma','9810000002','B-45, Dwarka Sector 7','Opp. Apollo Pharmacy','110078',DATE_SUB(CURDATE(), INTERVAL 0 DAY),'Evening (6:00 PM - 9:00 PM)',2585,2005,0,1773,0,25,1,2005,2005,207,'UPI on Delivery','Pending',NULL,0,0,NULL,'Pending','v90r5bne1cl8vi4j',DATE_SUB(NOW(), INTERVAL 1 DAY));

INSERT INTO order_items (order_id,product_id,product_name,qty,unit_mrp,unit_cost_price,unit_sold_price,item_status,delivered_qty) VALUES
(1,15,'Whisper Ultra Clean XL+ Sanitary Pads 30 pcs',2,330,231,271,'Delivered',2),
(1,17,'Himalaya Ashvagandha Tablets 60 tabs',1,250,185,225,'Delivered',1),
(2,1,'Cetaphil Gentle Skin Cleanser 125 ml',1,385,270,296,'Delivered',1),
(2,15,'Whisper Ultra Clean XL+ Sanitary Pads 30 pcs',2,330,231,244,'Delivered',2),
(2,11,'Dr Morepen Gluco One BG-03 Glucometer + 25 Strips',1,1050,651,777,'Delivered',1),
(3,3,'The Derma Co 1% Hyaluronic Sunscreen SPF 50 PA++++ 50 g',2,499,324,379,'Delivered',2),
(3,1,'Cetaphil Gentle Skin Cleanser 125 ml',1,385,270,296,'Delivered',1),
(4,15,'Whisper Ultra Clean XL+ Sanitary Pads 30 pcs',1,330,231,244,'Delivered',1),
(5,7,'MamyPoko Pants Extra Absorb Large (L) 54 pcs',1,899,674,728,'Delivered',1),
(6,8,'Himalaya Gentle Baby Wipes 72 pcs',2,199,143,159,'Delivered',2),
(7,3,'The Derma Co 1% Hyaluronic Sunscreen SPF 50 PA++++ 50 g',1,499,324,424,'Delivered',1),
(8,5,'Dot & Key Vitamin C + E Super Bright Moisturizer 60 ml',1,495,317,371,'Delivered',1),
(8,15,'Whisper Ultra Clean XL+ Sanitary Pads 30 pcs',2,330,231,244,'Delivered',2),
(9,5,'Dot & Key Vitamin C + E Super Bright Moisturizer 60 ml',1,495,317,421,'Pending',1),
(9,11,'Dr Morepen Gluco One BG-03 Glucometer + 25 Strips',2,1050,651,892,'Pending',2),
(9,12,'Accu-Chek Active Test Strips 50 pcs',1,1020,745,898,'Pending',1),
(10,17,'Himalaya Ashvagandha Tablets 60 tabs',2,250,185,225,'Delivered',2),
(11,11,'Dr Morepen Gluco One BG-03 Glucometer + 25 Strips',1,1050,651,777,'Delivered',1),
(12,14,'Flamingo Elastic Knee Support (Medium)',1,599,359,431,'Delivered',1),
(13,4,'Sebamed Clear Face Cleansing Gel 150 ml',1,650,468,507,'Pending',1),
(14,3,'The Derma Co 1% Hyaluronic Sunscreen SPF 50 PA++++ 50 g',1,499,324,424,'Delivered',1),
(15,11,'Dr Morepen Gluco One BG-03 Glucometer + 25 Strips',1,1050,651,777,'Pending',1),
(15,9,'Sebamed Baby Lotion 200 ml',2,575,426,466,'Pending',2),
(15,1,'Cetaphil Gentle Skin Cleanser 125 ml',1,385,270,296,'Pending',1);

INSERT INTO expenses (title,category,amount,expense_date) VALUES
 ('Poly bags & tape','Packaging',320,DATE_SUB(CURDATE(), INTERVAL 8 DAY)),
 ('Instagram ads','Marketing',500,DATE_SUB(CURDATE(), INTERVAL 5 DAY)),
 ('Printed flyers','Marketing',250,DATE_SUB(CURDATE(), INTERVAL 3 DAY)),
 ('Mobile recharge','Misc',239,DATE_SUB(CURDATE(), INTERVAL 2 DAY));

INSERT INTO reviews (product_id,user_name,customer_phone,rating,comment,is_verified) VALUES
 (1,'Rohit S.','9810000001',5,'Genuine product, delivered on time. Good price for members.',TRUE),
 (6,'Neha V.','9810000002',4,'Original Pampers, cheaper than local shop.',TRUE);
