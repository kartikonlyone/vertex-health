-- Run this ONCE on your existing (live / TiDB) database. Run each statement separately if your client needs it.
-- Admin reply + admin ratings for reviews
ALTER TABLE reviews MODIFY COLUMN customer_phone VARCHAR(20) NOT NULL;
ALTER TABLE reviews ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE reviews ADD COLUMN admin_reply VARCHAR(1000) NULL;
ALTER TABLE reviews ADD COLUMN replied_at DATETIME NULL;
-- (Membership plan prices 99 / 399 / 999 live in server/src/lib.js, no SQL change needed.)
-- Longer image links
ALTER TABLE products MODIFY COLUMN image_url VARCHAR(1000) NULL;
