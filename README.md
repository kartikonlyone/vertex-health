# Vertex Health: Online Store + VIP Membership Platform

React (Vite + Tailwind PWA) + Node/Express REST API + MySQL / MariaDB / TiDB.

```
Vertex Health/
├── README.md
├── .github/workflows/keepalive.yml     optional free ping for a sleeping Render backend
├── server/                              Node.js + Express API
│   ├── schema.sql                       clean, safe-to-re-run schema (never drops data)
│   ├── seed-demo.sql                    demo products/orders, local testing only
│   ├── clean-demo-data.sql              removes demo orders/customers (read the warning inside)
│   ├── .env.example
│   └── src/ index.js db.js lib.js auth.js plans.js orderlib.js storage.js routes/ public.js admin.js
└── client/                              React storefront, /admin dashboard, /bill/<order>/<token> bill page
    └── src/ api.js utils.js context/ components/ pages/ pages/admin/
```

## Run locally
```bash
# 1. database
mysql -u root -p < server/schema.sql
mysql -u root -p < server/seed-demo.sql        # optional demo data

# 2. API
cd server && cp .env.example .env              # edit DB_USER / DB_PASSWORD, ADMIN_PASSWORD, JWT_SECRET
npm install && npm run dev                     # http://localhost:5000

# 3. website (new terminal)
cd client && npm install && npm run dev        # http://localhost:5173  (admin: /admin)
```
Default admin login: `admin` / `ChangeMe@123`. Change it in `server/.env`. If a password contains `#`, put it in quotes.

## Deploy (Vercel + Render + TiDB)
**Render (backend) environment variables**
| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | your TiDB details |
| `DB_SSL` | `true` (TiDB Cloud needs TLS) |
| `JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` | your own strong values |
| `CORS_ORIGIN` | `https://vertex-health-alpha.vercel.app` (exact URL, no trailing slash; no wildcard is ever used) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | for permanent product photos |

**Vercel (frontend) environment variables:** `VITE_API_BASE` = your Render URL, `VITE_SITE_URL` = your Vercel URL.

**Your live database upgrades itself** when the new backend starts (look for `DB migrated:` lines in the Render logs). Take a TiDB backup first.

**Keep Render awake:** create a free monitor on UptimeRobot or cron-job.org that opens `https://<your-render-app>.onrender.com/api/health` every 10 minutes
(or use `.github/workflows/keepalive.yml`).

## What is new in this version
**VIP plans** (Admin > Settings > VIP membership plans): name, price, days, badge, active/hidden. Defaults: 1-Month Trial ₹99 / 30 days, 3-Month Saver ₹249 / 90 days, 1-Year Family Shield ₹999 / 365 days. A price change only affects new orders; placed orders keep their price and duration.
**Membership flow:** adding a pass to the cart gives VIP prices on the same order. The membership is `Pending` until the order is Delivered AND Paid, then it becomes `Active` for the plan's exact days (and extends a running plan). Cancelled / RTO orders cancel the membership.
**Item-level control** (Orders > Edit items & bill): Accept / Reject each item, change quantity, price, landing cost and MRP (optionally update the catalogue), ± manual adjustment, delivery-fee waiver. Bill, net profit and stock update automatically; rejected quantity returns to inventory.
**Payments:** mode Cash / UPI (QR) / Split, status Pending / Paid / Partial / Refunded, optional UTR. A UPI QR (`upi://pay?...`) is printed on every bill for the amount still due and changes when items are rejected. Add your UPI ID in Settings.
**Collection summary card** (top of Analytics and Orders): cash collected, UPI collected, pending COD.
**Picking list:** combined item counts for a date / slot, copy or print.
**WhatsApp buttons** on every order: Confirm Order, Send Updated Bill (with a private bill link), status updates.
**Store controls:** Open / Temporarily Closed / Next Slot only (with message) and a minimum order value, both shown clearly at checkout.
**Customer accounts:** phone + password. Order history and bills are private; the old open `/orders/customer/:phone` is now login-only. Someone who ordered as a guest proves ownership with an old order number when creating the password. Admin can reset a customer's password in Members.
**Duplicate-order guard:** the button disables with "Placing Order..." and the server accepts each checkout attempt only once.
**Security:** exact-origin CORS, rate limits, safe schema (no DROP / TRUNCATE), bill links use a secret token, VIP check returns only the first name.
**Images:** with Cloudinary keys uploads are permanent and automatically compressed. Without them uploads are temporary on free hosting; use image links.

## Known limits (honest list)
- A phone number + password is not OTP. A stranger could register a phone number nobody has used before. Add OTP (MSG91 / Firebase) when you have budget.
- The "VIP member check" by phone number (your original requirement) lets anyone who knows a member's number see member prices.
- Medical devices may need a drug / device sale licence, and buying from a retail chemist for resale needs proper wholesale bills. Check with a CA / drug inspector.
- GST invoice is not generated (bills are "order summary / estimate receipts").


## Update: self-service password recovery, delivery slots, dispatch board
**Forgot password, done by the customer (free, no admin needed).**
Login screen > *Forgot password?* offers two ways:
1. **Email code:** a 6-digit code (valid 15 minutes, 5 tries, max 3 emails per number per hour) is emailed to the recovery email saved in the account. Customers add the email when they create the account, or later in My Account ("Add a recovery email").
2. **Order details:** for customers without an email: mobile number + a previous order number + that order's delivery pincode (5 wrong tries lock the number for an hour).
After the reset the customer is signed in automatically. *Change password* is in My Account. Old passwords are never stored in readable form, so they cannot be re-sent; a new one is always set.
Setup for email (free): create a Brevo account, verify a sender email, create an API key, then set `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` on Render. Without them the Email tab is switched off and the Order-details method still works.
The admin "Reset login" button in Members stays as an emergency tool only.

**Delivery slots (Admin > Settings).** Structured form (name, from, to, order cutoff, max orders), live label preview, quick presets, per-slot Today / Tomorrow booking bars, Edit, Duplicate, Pause / Resume, *Close for today* (opens again tomorrow) and delete protection (a slot with orders is only paused).
*Why a new slot sometimes showed only for tomorrow:* a slot is offered for today only while its **cutoff time is still in the future**. The form now says this clearly and offers a one-click fix. For extra or special slots use **One day only**: pick today or tomorrow, it appears just for that date and expires by itself.

**Dispatch & Orders board.** Compact rows instead of big cards: search (order no., name, phone), Today / Tomorrow / any date, status tabs with live counts, slot pills with counts, one-click next step (Pack, Dispatch, Delivered, Collect payment), bulk *Mark Packed / Out for Delivery*, group-by-area for routes, expandable details with every action.

**Your own additions are kept:** Meta Pixel (`client/public/fbevents.js`, events in the cart / product code), Search Console tag, and the TiDB SSL setting in `server/src/db.js`. Small safe tweaks: the Pixel debug log only prints in development, tracking can never break the store, and Purchase is sent with the order number as `eventID` and only once per order.
