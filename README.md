# Vertex Health: Online Store + VIP Membership Platform

React (Vite + Tailwind PWA) + Node/Express REST API + MySQL/MariaDB.

```
Vertex Health/
├── README.md
├── server/                      Node.js + Express API
│   ├── schema.sql               11 tables + demo seed data
│   ├── clean-demo-data.sql      run once before going live
│   ├── .env.example
│   ├── package.json
│   ├── uploads/                 product images uploaded from admin
│   └── src/
│       ├── index.js             app, security, static serving
│       ├── db.js  lib.js  auth.js
│       └── routes/ public.js  admin.js
└── client/                      React storefront + /admin dashboard
    ├── index.html  vite.config.js  tailwind.config.js
    ├── public/ manifest.json, icons/, img/
    └── src/
        ├── api.js  utils.js  index.css  main.jsx  App.jsx
        ├── context/ CartContext.jsx  AuthContext.jsx
        ├── components/ (Navbar, ProductCard, CartDrawer, BillModal ...)
        └── pages/ Storefront.jsx, admin/ (Analytics, Orders, Inventory, Members, SettingsTab)
```

## Run locally (3 steps)

Requirements: Node 18+, MySQL 8 or MariaDB 10.5+.

**1. Database**
```bash
cd server
mysql -u root -p < schema.sql
```

**2. API server**
```bash
cd server
cp .env.example .env        # edit DB_USER / DB_PASSWORD, ADMIN_PASSWORD, JWT_SECRET
npm install
npm run dev                 # http://localhost:5000
```

**3. Frontend (new terminal)**
```bash
cd client
npm install
npm run dev                 # http://localhost:5173   (admin: /admin)
```
Default admin login: `admin` / `ChangeMe@123` (change in `server/.env`).

## Production (single server)
```bash
cd client && npm install && npm run build
cd ../server && npm install
# set NODE_ENV=production in .env (server refuses to start with default password / secret)
node src/index.js           # serves API + built site on one port
```
Use pm2 + nginx + HTTPS (Let's Encrypt). PWA install needs HTTPS.

## What I fixed / added versus your spec
1. **Free delivery threshold conflict**: spec said ₹399 in one place and ₹299 in another. Now: ₹399 for everyone, ₹299 for VIP members. All amounts are editable in Admin > Settings.
2. **Profit formula**: delivery fee collected from the customer was missing. Now `net_profit = items − coupon − cost + delivery fee − delivery cost`. Delivery cost per order is a setting.
3. **No double counting**: expenses of category "Delivery" are not subtracted again in total P&L (delivery cost is already inside every order's profit).
4. **Membership revenue** counts every non-cancelled paid plan. If the order that bought a plan is Cancelled/RTO, the plan is revoked and the old expiry restored.
5. **Server-side truth**: prices, cost, member status, coupon, delivery fee, slot cutoff (in IST), slot capacity, stock and expiry are all re-checked inside one DB transaction with row locks (no overselling).
6. Cancelled/RTO is final (stock is restored once). Delivered orders cannot be changed.
7. Slots capacity (`max_orders`) is enforced and shown as "Full / N left". Delivery date limited to today/tomorrow.
8. Security: helmet, rate limits (login, phone lookups, orders), admin password from env, JWT 12h, image upload type/size limits, production start guard.
9. Added: order tracking by phone, reviews only for delivered products (one per customer), restock "Done" marking, member "Lapsed" status, renew buttons, coupon min-order check, margin warning when VIP price is below cost, per-slot delivery slips, demo-data cleaner, PWA offline caching.
10. Customer prices are never sent with `cost_price`; only admin endpoints can read it.

## IMPORTANT business and legal points (please verify)
- **Medical devices are NOT fully "zero license".** BP monitors, glucometers + strips, nebulizers and digital thermometers are *notified medical devices* in India (Medical Devices Rules 2017). Selling them can require a drug/device **sale licence** from your state drug controller (CDSCO/State FDA). Start with skincare, baby care, hygiene, ortho supports and wellness; add devices only after checking with your local drug inspector / a CA.
- **Friend's medical store as supplier:** a retail chemist generally cannot sell to a non-licensee for resale. Ask for a proper **wholesale GST/cash bill**, or buy from a distributor. Keep purchase bills for batch/expiry traceability.
- **GST:** the ₹40 lakh limit applies to goods suppliers *within a state*; registration is mandatory earlier for inter-state sales or if you sell through marketplaces. Talk to a CA before launch. The bill shown is an "order summary / estimate receipt", not a tax invoice.
- **Expiry:** the shop refuses to sell expired items (server-side). Keep batch + expiry updated.
- **Phone-only VIP unlock** (as you asked) means anyone who knows a member's number can get member prices. The server only checks the number; if abuse happens, add OTP (MSG91 / Twilio) in `members/verify`.
- Margins in your sheet are thin at VIP prices (4 to 10%). The Add Product form warns you if VIP margin goes negative. Delivery cost (~₹25) can eat the profit on small orders, so check the Analytics tab weekly.

## Daily workflow
1. Admin > Dispatch: filter *Today + Evening slot*, tick "Group by Landmark" and print Delivery Slips.
2. Buy the confirmed items (JIT), mark orders **Packed**, then **Out for Delivery** (one-click WhatsApp message), then **Delivered** after cash/UPI.
3. Restock alerts: Inventory tab > "Customer restock requests" > Notify.

## Update notes (Dec 2026)
**Database (run once on your live TiDB):** `server/migrations/2026-12-reviews-and-plans.sql`
**Plans:** Monthly ₹99, Quarterly ₹399, Yearly ₹999 (edit `PLANS` in `server/src/lib.js`).
**Vercel env vars:** `VITE_API_BASE=https://<your-render-app>.onrender.com`, `VITE_SITE_URL=https://<your-site>.vercel.app` (needed for WhatsApp preview image and uploaded product images).
**Render env:** `CORS_ORIGIN=https://<your-site>.vercel.app`.
**Keep backend awake:** UptimeRobot HTTP monitor on `https://<your-render-app>.onrender.com/health` every 5 min.
**Uploads on Render:** the free disk is wiped on every deploy/restart, so use the *Image URL* field (Cloudinary / Imgur / ImageKit) for product photos instead of file upload.

## Update notes (search, pagination, forms)
- Homepage: 12 products per page with page numbers (server-side). Search is typo-tolerant, ignores punctuation/case, understands synonyms (e.g. "blood pressure" finds BP monitors) and shows similar products when nothing matches every word.
- Admin lists are paginated (Inventory 12, Orders 12, Members 15, Expenses 8, Reviews 6).
- Fixed: typing in admin price fields no longer loses focus after one digit (inline component remount). Fixed: Orders filter crash.
- Images: https links, Google Drive / Imgur / Dropbox share links, remove-image button, fallback picture for broken links.
