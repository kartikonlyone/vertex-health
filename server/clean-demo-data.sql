-- !!! DELETES ALL ORDERS, CUSTOMERS, MEMBERSHIPS, REVIEWS, RESTOCK REQUESTS AND EXPENSES !!!
-- Only for removing the demo data from seed-demo.sql BEFORE you go live. Keeps products, slots, plans, coupons and settings.
-- Take a backup first. Never run this on a database with real customers.
USE vertex_health;
DELETE FROM order_items;
DELETE FROM memberships;
DELETE FROM reviews;
DELETE FROM stock_alerts;
DELETE FROM expenses;
DELETE FROM orders;
DELETE FROM users;
