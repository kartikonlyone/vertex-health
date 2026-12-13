-- Run ONCE before going live to remove demo orders/customers/reviews/expenses (keeps products, slots, coupons, settings)
USE vertex_health;
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE order_items; TRUNCATE orders; TRUNCATE memberships; TRUNCATE reviews; TRUNCATE stock_alerts; TRUNCATE expenses; TRUNCATE users;
SET FOREIGN_KEY_CHECKS = 1;
