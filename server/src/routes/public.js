import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { q, tx, newToken } from '../db.js';
import crypto from 'crypto';
import { requireCustomer, signCustomer } from '../auth.js';
import { mailConfigured, sendMail } from '../mailer.js';
import {
  HttpError, wrap, istNow, addDays, isPhone, isPincode, clean, money, parseJSON,
  isActiveMember, calcCoupon, deliveryFee,
} from '../lib.js';
import { listPlans, getActivePlan } from '../plans.js';
import { PUBLIC_ORDER_COLS, attachItems } from '../orderlib.js';
const r = Router();
const PUBLIC_COLS = `p.id,p.name,p.brand,p.category,p.image_url,p.gallery_images,p.highlights,p.mrp,
  p.selling_price,p.member_price,p.stock_qty,p.batch_no,p.expiry_date`;
const withRating = `LEFT JOIN (SELECT product_id, ROUND(AVG(rating),1) avg_rating, COUNT(*) review_count FROM reviews GROUP BY product_id) rv ON rv.product_id = p.id`;
const shapeProduct = (p) => ({
  ...p,
  gallery_images: parseJSON(p.gallery_images, []),
  highlights: parseJSON(p.highlights, []),
  avg_rating: Number(p.avg_rating || 0),
  review_count: Number(p.review_count || 0),
});

async function getSettings(conn = null) {
  const rows = conn ? (await conn.query('SELECT * FROM store_settings WHERE id=1'))[0] : await q('SELECT * FROM store_settings WHERE id=1');
  const s = rows[0];
  s.serviceable_pincodes = parseJSON(s.serviceable_pincodes, []);
  return s;
}


/* ---------- Delivery slot options (shared by store-config and order validation) ---------- */
async function slotOptions(Q, now) {
  const tomorrow = addDays(now.date, 1);
  // a slot with slot_date is a one-day slot: offered only on that date, then it expires by itself
  const slots = (await Q('SELECT id,slot_label,cutoff_time,max_orders,closed_date,slot_date FROM delivery_slots WHERE is_active=1 AND (slot_date IS NULL OR slot_date >= ?) ORDER BY cutoff_time', [now.date])).map(({ closed_date, ...s }) => ({ ...s, closed_today: closed_date === now.date }));
  const booked = await Q(
    `SELECT delivery_date d, delivery_slot l, COUNT(*) c FROM orders WHERE delivery_date IN (?,?) AND order_status NOT IN ('Cancelled','RTO') GROUP BY delivery_date, delivery_slot`, [now.date, tomorrow]);
  const cnt = {}; booked.forEach((b) => { cnt[`${b.d}|${b.l}`] = Number(b.c); });
  const options = [];
  for (const s of slots) if (now.time < s.cutoff_time && !s.closed_today && (!s.slot_date || s.slot_date === now.date)) options.push({ date: now.date, slot: s });   // closed-for-today and other-day slots are not offered
  for (const s of slots) if (!s.slot_date || s.slot_date === tomorrow) options.push({ date: tomorrow, slot: s });
  options.forEach((o) => { o.booked = cnt[`${o.date}|${o.slot.slot_label}`] || 0; o.full = o.booked >= o.slot.max_orders; });
  return { slots, options, cnt, tomorrow };
}

/* ---------- Store config ---------- */
r.get('/store-config', wrap(async (_req, res) => {
  const now = istNow();
  const s = await getSettings();
  const { slots, options, cnt, tomorrow } = await slotOptions(q, now);
  const next = options.find((o) => !o.full);
  res.json({
    is_store_open: s.store_status !== 'Closed',
    store_status: s.store_status,
    status_message: s.status_message,
    announcement_text: s.announcement_text,
    serviceable_pincodes: s.serviceable_pincodes,
    whatsapp_number: s.whatsapp_number,
    delivery_fee: s.delivery_fee,
    free_delivery_min: s.free_delivery_min,
    member_free_delivery_min: s.member_free_delivery_min,
    min_order_value: s.min_order_value,
    email_recovery: mailConfigured(),
    plans: await listPlans(),
    server_time: now,
    tomorrow,
    next_slot: next ? { date: next.date, slot_id: next.slot.id } : null,
    slots: slots.map((sl) => ({ ...sl, booked_today: cnt[`${now.date}|${sl.slot_label}`] || 0, booked_tomorrow: cnt[`${tomorrow}|${sl.slot_label}`] || 0 })),
  });
}));

/* ---------- Products ---------- */
/* ---------- Smart search ----------
   Works on any DB collation: lower-case, accents & punctuation removed, every word must match
   (name / brand / category / highlights), small spelling mistakes tolerated ("ceteaphil", "pamper", "glucometr"). */
const norm = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim();
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
// words people use for the same thing (Hinglish/English). A token also matches if one of its "cousins" matches.
const SYN_GROUPS = [
  ['bp', 'blood', 'pressure', 'bpmonitor', 'sphygmomanometer'], ['sugar', 'glucose', 'glucometer', 'gluco', 'diabetes', 'diabetic'],
  ['fever', 'thermometer', 'temperature'], ['sunscreen', 'sunblock', 'spf', 'sun'], ['nappy', 'nappies', 'diaper', 'diapers', 'pamper', 'pampers'],
  ['sanitary', 'pad', 'pads', 'napkin', 'period'], ['moisturizer', 'moisturiser', 'cream', 'lotion', 'hydrating'], ['face', 'facewash', 'cleanser', 'wash'],
  ['vitamin', 'vit', 'vitc'], ['baby', 'infant', 'newborn', 'kids', 'kid'], ['knee', 'ortho', 'support', 'brace', 'belt'], ['ashwagandha', 'ashvagandha', 'immunity', 'stress'],
];
const cousins = (t) => { const out = new Set(); SYN_GROUPS.forEach((g) => { if (g.includes(t)) g.forEach((x) => x !== t && out.add(x)); }); return [...out]; };
function directScore(t, hay) {
  if (t.length <= 2) return hay.words.some((w) => w === t || (t.length === 2 && w.startsWith(t))) ? 2 : 0; // 1-2 letter words must match whole words (else "c" matches everything)
  const stem = t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t;
  if (hay.text.includes(t) || hay.text.includes(stem)) return hay.nameText.includes(stem) ? 4 : 2;
  if (t.length >= 3 && hay.compact.includes(t)) return 2;               // "spf50" vs "SPF 50", "mamypoko" vs "Mamy Poko"
  if (t.length >= 4) {
    const max = t.length >= 6 ? 2 : 1;                                  // typos: "ceteaphil", "cetafil", "glucometr"
    for (const w of hay.words) if (editDistance(t, w, max) <= max || editDistance(t, w.slice(0, t.length), 1) <= 1) return 1;
  }
  return 0;
}
function tokenScore(t, hay) {
  const d = directScore(t, hay);
  if (d) return d;
  for (const c of cousins(t)) if (directScore(c, hay)) return 1;
  return 0;
}
const searchProducts = (list, search) => {
  const tokens = norm(search).split(' ').filter(Boolean).slice(0, 6);
  if (!tokens.length) return { list, partial: false };
  const exact = [], some = [];
  for (const p of list) {
    const nameText = norm(`${p.name} ${p.brand}`);
    const text = norm(`${p.name} ${p.brand} ${p.category} ${(parseJSON(p.highlights, []) || []).join(' ')}`);
    const hay = { nameText, text, compact: text.replace(/ /g, ''), words: text.split(' ') };
    let score = 0, matched = 0;
    for (const t of tokens) { const sc = tokenScore(t, hay); if (sc) { matched++; score += sc; } }
    if (!matched) continue;
    if (nameText.startsWith(tokens[0])) score += 3;
    (matched === tokens.length ? exact : some).push({ p, score, matched });
  }
  const rank = (a, b) => b.matched - a.matched || b.score - a.score || (b.p.stock_qty > 0) - (a.p.stock_qty > 0) || a.p.name.localeCompare(b.p.name);
  if (exact.length || tokens.length === 1) return { list: exact.sort(rank).map((x) => x.p), partial: false };
  return { list: some.sort(rank).map((x) => x.p), partial: some.length > 0 }; // nothing contains every word: show the closest products
};

r.get('/products', wrap(async (req, res) => {
  const { search, category } = req.query;
  const where = ['p.is_active = 1']; const params = [];
  if (category && category !== 'All') { where.push('p.category = ?'); params.push(String(category)); }
  let list = await q(`SELECT ${PUBLIC_COLS}, rv.avg_rating, rv.review_count FROM products p ${withRating} WHERE ${where.join(' AND ')}`, params);
  let partial = false;
  if (clean(search || '', 80)) ({ list, partial } = searchProducts(list, search));
  else list.sort((a, b) => (b.stock_qty > 0) - (a.stock_qty > 0) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  if (!req.query.page) return res.json(list.map(shapeProduct)); // no page param = full list (cart upsell / reorder)
  const limit = Math.min(60, Math.max(4, Number(req.query.limit) || 12));
  const total = list.length, pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(pages, Math.max(1, Number(req.query.page) || 1));
  res.json({ items: list.slice((page - 1) * limit, page * limit).map(shapeProduct), total, page, pages, limit, partial });
}));

r.get('/products/:id', wrap(async (req, res) => {
  const rows = await q(`SELECT ${PUBLIC_COLS}, rv.avg_rating, rv.review_count FROM products p ${withRating} WHERE p.id=? AND p.is_active=1`, [req.params.id]);
  if (!rows.length) throw new HttpError(404, 'Product not found');
  const p = shapeProduct(rows[0]);
  const reviews = await q(
    `SELECT id,user_name,rating,comment,is_verified,is_admin,admin_reply,DATE(replied_at) AS replied_at,DATE(created_at) AS created_at FROM reviews WHERE product_id=? ORDER BY created_at DESC LIMIT 30`, [p.id]);
  const related = (await q(
    `SELECT ${PUBLIC_COLS}, rv.avg_rating, rv.review_count FROM products p ${withRating}
     WHERE p.category=? AND p.id<>? AND p.is_active=1 ORDER BY (p.stock_qty>0) DESC, RAND() LIMIT 4`, [p.category, p.id])).map(shapeProduct);
  res.json({ ...p, reviews, related });
}));


/* ---------- Notify me / reviews ---------- */
r.post('/stock-alerts', wrap(async (req, res) => {
  const { product_id, phone } = req.body;
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  const [p] = await q('SELECT id FROM products WHERE id=?', [product_id]);
  if (!p) throw new HttpError(404, 'Product not found');
  await q('INSERT INTO stock_alerts (product_id, customer_phone) VALUES (?,?) ON DUPLICATE KEY UPDATE is_notified=0, created_at=NOW()', [product_id, phone]);
  res.json({ ok: true, message: "Done! We'll WhatsApp you when it's back in stock." });
}));

// Reviews need a signed-in customer; the phone comes from the login, never from the request body.
r.post('/reviews', requireCustomer, wrap(async (req, res) => {
  const { product_id, rating, comment } = req.body;
  const phone = req.customer.phone;
  const rt = Number(rating);
  if (!Number.isInteger(rt) || rt < 1 || rt > 5) throw new HttpError(400, 'Rating must be 1 to 5');
  const bought = await q(
    `SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id=o.id
     WHERE o.customer_phone=? AND oi.product_id=? AND o.order_status='Delivered' AND oi.item_status<>'Rejected' LIMIT 1`, [phone, product_id]);
  if (!bought.length) throw new HttpError(403, 'Only customers with a delivered order of this product can review it');
  const [u] = await q('SELECT name FROM users WHERE phone=?', [phone]);
  await q(
    `INSERT INTO reviews (product_id,user_name,customer_phone,rating,comment,is_verified) VALUES (?,?,?,?,?,1)
     ON DUPLICATE KEY UPDATE rating=VALUES(rating), comment=VALUES(comment)`,
    [product_id, clean(u?.name || 'Customer', 60), phone, rt, clean(comment, 1000)]);
  res.json({ ok: true, message: 'Thanks for your review!' });
}));

/* ---------- Members / coupons ---------- */
r.post('/members/verify', wrap(async (req, res) => {
  const { phone } = req.body;
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  const [u] = await q('SELECT name,is_member,membership_plan,membership_expiry FROM users WHERE phone=?', [phone]);
  if (!isActiveMember(u, istNow().date)) return res.json({ is_member: false });
  res.json({ is_member: true, name: String(u.name).split(' ')[0], plan: u.membership_plan, expiry: u.membership_expiry }); // first name only
}));

r.post('/coupons/validate', wrap(async (req, res) => {
  const code = clean(req.body.code, 40).toUpperCase();
  const subtotal = Number(req.body.subtotal) || 0;
  const [c] = await q('SELECT * FROM coupons WHERE code=?', [code]);
  const discount = calcCoupon(c, subtotal, istNow().date);
  res.json({ valid: true, code, discount, discount_type: c.discount_type, discount_value: c.discount_value, min_order_amount: c.min_order_amount });
}));

/* ---------- Place order ---------- */
const UUID = /^[0-9a-f-]{16,36}$/i;
class DuplicateOrder extends Error {}

async function orderPayload(Q, row, extra = {}) {
  const [o] = await attachItems(Q, [{ ...row }]);
  const cols = PUBLIC_ORDER_COLS.replace(/\s+/g, '').split(',');
  const out = {}; cols.forEach((k) => { out[k] = o[k]; });
  return { ...out, items: o.items, ...extra };
}

r.post('/orders', wrap(async (req, res) => {
  const b = req.body || {};
  const name = clean(b.name, 120), address = clean(b.address, 500), landmark = clean(b.landmark, 200);
  if (name.length < 2) throw new HttpError(400, 'Please enter your name');
  if (!isPhone(b.phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  if (!isPincode(b.pincode)) throw new HttpError(400, 'Enter a valid 6-digit pincode');
  if (address.length < 8) throw new HttpError(400, 'Please enter your full address');
  const payment = b.payment_mode === 'UPI on Delivery' ? 'UPI on Delivery' : 'COD';
  const planId = Number(b.plan_id) || null;
  const idem = UUID.test(String(b.idempotency_key || '')) ? String(b.idempotency_key) : null;

  // double-click / retry protection: the same checkout attempt always returns the same order
  if (idem) {
    const [dup] = await q('SELECT * FROM orders WHERE idem_key=?', [idem]);
    if (dup) return res.status(200).json(await orderPayload(q, dup, { duplicate: true }));
  }

  const lines = new Map();
  for (const it of Array.isArray(b.items) ? b.items : []) {
    const id = Number(it.product_id), qty = Math.floor(Number(it.qty));
    if (!id || !qty || qty < 1) continue;
    lines.set(id, Math.min(10, (lines.get(id) || 0) + qty));
  }
  if (!lines.size) throw new HttpError(400, 'Your cart is empty');

  let created;
  try {
    created = await tx(async (conn) => {
      const Q = async (sql, p = []) => (await conn.query(sql, p))[0];
      const now = istNow();
      const settings = await getSettings(conn);
      if (settings.store_status === 'Closed') throw new HttpError(403, settings.status_message || 'The store is temporarily closed. Please try again later.');
      if (!settings.serviceable_pincodes.includes(String(b.pincode))) throw new HttpError(400, `Sorry, we don't deliver to ${b.pincode} yet.`);

      // delivery slot: cutoff, capacity, and "Next Slot only" mode
      const [slot] = await Q('SELECT * FROM delivery_slots WHERE id=? AND is_active=1 FOR UPDATE', [Number(b.slot_id)]);
      if (!slot) throw new HttpError(400, 'Please choose a delivery slot');
      const dd = String(b.delivery_date);
      if (dd !== now.date && dd !== addDays(now.date, 1)) throw new HttpError(400, 'Delivery is available for today or tomorrow only');
      if (dd === now.date && now.time >= slot.cutoff_time) throw new HttpError(400, 'This slot has closed for today. Please pick another slot.');
      if (slot.closed_date && slot.closed_date === dd) throw new HttpError(400, 'This slot is closed for the day. Please pick another slot.');
      if (slot.slot_date && slot.slot_date !== dd) throw new HttpError(400, 'This slot is not available on the chosen date. Please pick another slot.');
      const { options } = await slotOptions(Q, now);
      const chosen = options.find((o) => o.date === dd && o.slot.id === slot.id);
      if (!chosen || chosen.full) throw new HttpError(400, 'This slot is full. Please pick another slot.');
      if (settings.store_status === 'NextSlot') {
        const next = options.find((o) => !o.full);
        if (!next || next.date !== dd || next.slot.id !== slot.id) throw new HttpError(400, `We are only accepting orders for the next slot right now (${next ? next.slot.slot_label : 'none available'}).`);
      }

      const ids = [...lines.keys()];
      const prods = await Q('SELECT * FROM products WHERE id IN (?) FOR UPDATE', [ids]);
      const byId = new Map(prods.map((p) => [p.id, p]));
      const [user] = await Q('SELECT * FROM users WHERE phone=? FOR UPDATE', [b.phone]);
      const plan = planId ? await getActivePlan(Q, planId) : null;
      if (planId && !plan) throw new HttpError(400, 'This membership plan is no longer available. Please choose another.');
      const memberNow = isActiveMember(user, now.date);
      const memberPricing = memberNow || !!plan;   // a VIP pass in the cart gives VIP prices on this very order

      let sMrp = 0, sSell = 0, sCost = 0; const items = [];
      for (const [id, qty] of lines) {
        const p = byId.get(id);
        if (!p || !p.is_active) throw new HttpError(400, 'A product in your cart is no longer available');
        if (p.stock_qty < qty) throw new HttpError(400, `Only ${p.stock_qty} left of "${p.name}"`);
        if (p.expiry_date && p.expiry_date < now.date) throw new HttpError(400, `"${p.name}" is expired and cannot be sold`);
        const price = Number(memberPricing ? p.member_price : p.selling_price);
        sMrp += p.mrp * qty; sSell += price * qty; sCost += Number(p.cost_price) * qty;
        items.push({ id, name: p.name, qty, mrp: p.mrp, cost: p.cost_price, price });
      }
      sMrp = money(sMrp); sSell = money(sSell); sCost = money(sCost);
      if (Number(settings.min_order_value) > 0 && sSell < Number(settings.min_order_value))
        throw new HttpError(400, `Minimum order value is ₹${settings.min_order_value}. Please add ₹${money(settings.min_order_value - sSell)} more.`);

      let discount = 0, couponCode = null, cpType = null, cpValue = null;
      if (b.coupon_code) {
        couponCode = clean(b.coupon_code, 40).toUpperCase();
        const [cp] = await Q('SELECT * FROM coupons WHERE code=?', [couponCode]);
        discount = calcCoupon(cp, sSell, now.date); cpType = cp.discount_type; cpValue = cp.discount_value;
      }
      const fee = deliveryFee(settings, sSell, memberPricing);
      const delExp = Number(settings.delivery_cost_per_order);
      const planFee = plan ? Number(plan.price) : 0;     // price is snapshotted on the order: later plan price changes never touch it
      const total = money(sSell - discount + fee + planFee);
      const profit = money(sSell - discount - sCost + fee - delExp);

      let userId = user?.id;
      if (user) await Q('UPDATE users SET name=?, address=?, landmark=?, pincode=? WHERE id=?', [name, address, landmark, b.pincode, user.id]);
      else userId = (await Q('INSERT INTO users (name,phone,address,landmark,pincode) VALUES (?,?,?,?,?)', [name, b.phone, address, landmark, b.pincode])).insertId;

      let orderNumber, orderId;
      for (let i = 0; i < 5; i++) {
        orderNumber = 'VH' + now.date.replaceAll('-', '').slice(2) + Math.random().toString(36).slice(2, 6).toUpperCase();
        try {
          orderId = (await Q(
            `INSERT INTO orders (order_number,user_id,customer_name,customer_phone,delivery_address,landmark,pincode,delivery_date,delivery_slot,
              subtotal_mrp,subtotal_selling,discount_amount,coupon_code,coupon_type,coupon_value,total_cost,delivery_fee,delivery_expense,
              membership_plan_id,membership_plan,membership_days,membership_fee,member_pricing,original_total,total_payable,net_profit,payment_mode,bill_token,idem_key)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [orderNumber, userId, name, b.phone, address, landmark, b.pincode, dd, slot.slot_label, sMrp, sSell, discount, couponCode, cpType, cpValue, sCost, fee, delExp,
             plan?.id || null, plan?.name || null, plan?.duration_days || null, planFee, memberPricing ? 1 : 0, total, total, profit, payment, newToken(16), idem])).insertId;
          break;
        } catch (e) {
          if (e.code !== 'ER_DUP_ENTRY') throw e;
          if (/idem/i.test(e.sqlMessage || '')) throw new DuplicateOrder();
          if (i === 4) throw e;
        }
      }
      for (const it of items) {
        await Q('INSERT INTO order_items (order_id,product_id,product_name,qty,unit_mrp,unit_cost_price,unit_sold_price,item_status,delivered_qty) VALUES (?,?,?,?,?,?,?,?,?)',
          [orderId, it.id, it.name, it.qty, it.mrp, it.cost, it.price, 'Pending', it.qty]);
        await Q('UPDATE products SET stock_qty = stock_qty - ? WHERE id=?', [it.qty, it.id]);
      }
      let membership = null;
      if (plan) {   // stays Pending until the order is Delivered + Paid (activated from the admin panel)
        await Q(`INSERT INTO memberships (user_id,order_id,plan_name,amount_paid,duration_days,start_date,end_date,prev_expiry,status) VALUES (?,?,?,?,?,?,?,?,'Pending')`,
          [userId, orderId, plan.name, planFee, plan.duration_days, now.date, now.date, user?.membership_expiry || null]);
        membership = { plan: plan.name, days: plan.duration_days, status: 'Pending' };
      }
      const [row] = await Q('SELECT * FROM orders WHERE id=?', [orderId]);
      return orderPayload(Q, row, { membership });
    });
  } catch (e) {
    if (e instanceof DuplicateOrder) { const [dup] = await q('SELECT * FROM orders WHERE idem_key=?', [idem]); return res.status(200).json(await orderPayload(q, dup, { duplicate: true })); }
    throw e;
  }
  res.status(201).json(created);
}));

/* ---------- Public bill link (unguessable token, no login needed) ---------- */
r.get('/bill/:orderNumber/:token', wrap(async (req, res) => {
  const [o] = await q(`SELECT ${PUBLIC_ORDER_COLS} FROM orders WHERE order_number=? AND bill_token=?`, [String(req.params.orderNumber).slice(0, 20), String(req.params.token).slice(0, 16)]);
  if (!o) throw new HttpError(404, 'Bill not found. Please check the link.');
  await attachItems(q, [o]);
  const s = await getSettings();
  res.json({ order: o, store: { whatsapp_number: s.whatsapp_number, upi_id: s.upi_id, upi_name: s.upi_name || 'Vertex Health' } });
}));

/* ---------- Customer: profile + history + bills (login required, own phone only) ---------- */
r.get('/orders/customer/:phone', requireCustomer, wrap(async (req, res) => {
  const phone = req.params.phone;
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  if (phone !== req.customer.phone) throw new HttpError(403, 'You can only view your own orders');
  const now = istNow();
  const [u] = await q('SELECT id,name,phone,email,address,landmark,pincode,is_member,membership_plan,membership_expiry FROM users WHERE phone=?', [phone]);
  const orders = await attachItems(q, await q(`SELECT ${PUBLIC_ORDER_COLS} FROM orders WHERE customer_phone=? ORDER BY id DESC LIMIT 50`, [phone]));
  const [pend] = await q(`SELECT plan_name, duration_days FROM memberships WHERE user_id=? AND status='Pending' ORDER BY id DESC LIMIT 1`, [u?.id || 0]);
  res.json({ profile: u ? { ...u, email: undefined, email_masked: maskEmail(u.email), is_member: isActiveMember(u, now.date), pending_plan: pend || null } : null, orders });
}));

/* ---------- Customer accounts: register / login (phone + password) ---------- */
const EMAIL_RE = /^[^\s@,;]{1,64}@[^\s@,;]+\.[A-Za-z]{2,}$/;
const cleanEmail = (e) => String(e ?? '').trim().toLowerCase().slice(0, 120);
const maskEmail = (e) => { if (!e) return null; const [n, d] = e.split('@'); return `${n.slice(0, 1)}${'*'.repeat(Math.max(2, Math.min(5, n.length - 1)))}@${d}`; };
const publicUser = (u) => ({ id: u.id, name: u.name, phone: u.phone, address: u.address, landmark: u.landmark, pincode: u.pincode, email_masked: maskEmail(u.email) });

// small in-memory attempt limiter (per phone number); the IP-level limiter in index.js sits on top of it
const limiter = (max, windowMs) => {
  const m = new Map();
  const live = (k) => { const e = m.get(k); if (e && e.reset > Date.now()) return e; m.delete(k); return null; };
  return { blocked: (k) => (live(k)?.n || 0) >= max, hit: (k) => { const e = live(k) || { n: 0, reset: Date.now() + windowMs }; e.n++; m.set(k, e); }, clear: (k) => m.delete(k) };
};
const sendLimit = limiter(3, 60 * 60 * 1000);       // max 3 reset e-mails per phone number per hour
const orderRecoverLimit = limiter(5, 60 * 60 * 1000); // max 5 wrong tries per phone number per hour
const codeHash = (uid, code) => crypto.createHmac('sha256', process.env.JWT_SECRET || 'dev-secret').update(`${uid}:${code}`).digest('hex');
const okPassword = (p) => { const s = String(p ?? ''); if (s.length < 6 || s.length > 72) throw new HttpError(400, 'Password must be 6 to 72 characters'); return s; };

r.post('/customer/register', wrap(async (req, res) => {
  const { phone, password, order_number } = req.body || {};
  const name = clean(req.body?.name, 120);
  const email = cleanEmail(req.body?.email);
  if (email && !EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address (or leave it empty)');
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  if (name.length < 2) throw new HttpError(400, 'Please enter your name');
  if (String(password || '').length < 6 || String(password).length > 72) throw new HttpError(400, 'Password must be 6 to 72 characters');
  const hash = await bcrypt.hash(String(password), 10);
  const [u] = await q('SELECT * FROM users WHERE phone=?', [phone]);
  if (u?.password_hash) throw new HttpError(409, 'An account already exists for this number. Please sign in.');
  if (u) {
    // The number already has a guest profile / orders: prove ownership with one of its order numbers (printed on the bill / WhatsApp message)
    const [owned] = await q('SELECT 1 FROM orders WHERE customer_phone=? AND order_number=? LIMIT 1', [phone, clean(order_number, 20).toUpperCase()]);
    const [anyOrder] = await q('SELECT 1 FROM orders WHERE customer_phone=? LIMIT 1', [phone]);
    if (anyOrder && !owned) throw new HttpError(403, 'For your security, enter one of your previous order numbers (it is on your bill / WhatsApp message) to set up your account.', { need_order_number: true });
    await q('UPDATE users SET password_hash=?, name=?, email=COALESCE(?, email) WHERE id=?', [hash, name, email || null, u.id]);
    return res.status(201).json({ token: signCustomer(u), user: publicUser({ ...u, name, email: email || u.email }) });
  }
  const id = (await q('INSERT INTO users (name,phone,password_hash,email) VALUES (?,?,?,?)', [name, phone, hash, email || null])).insertId;
  const user = { id, name, phone, email };
  res.status(201).json({ token: signCustomer(user), user: publicUser(user) });
}));

r.post('/customer/login', wrap(async (req, res) => {
  const { phone, password } = req.body || {};
  const [u] = isPhone(phone) ? await q('SELECT * FROM users WHERE phone=?', [phone]) : [];
  const ok = u?.password_hash ? await bcrypt.compare(String(password || ''), u.password_hash) : false;
  if (!ok) throw new HttpError(401, 'Incorrect mobile number or password');
  res.json({ token: signCustomer(u), user: publicUser(u) });
}));

/* ---------- Self-service password recovery (free, no admin involved) ---------- */
// 1) Email code: the customer gets a 6-digit code on the recovery e-mail saved in their account
r.post('/customer/forgot', wrap(async (req, res) => {
  const { phone } = req.body || {};
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  if (!mailConfigured()) throw new HttpError(503, 'Email recovery is not available yet. Please use "Recover with order details" instead.', { email_recovery: false });
  if (sendLimit.blocked(phone)) throw new HttpError(429, 'Too many requests for this number. Please try again after an hour.');
  sendLimit.hit(phone);   // counted for every number, so the limiter cannot be used to find out which numbers have accounts
  const [u] = await q('SELECT * FROM users WHERE phone=?', [phone]);
  if (u?.password_hash && u.email) {
    const code = String(crypto.randomInt(100000, 1000000));
    await q('UPDATE users SET reset_code_hash=?, reset_code_expires=DATE_ADD(NOW(), INTERVAL 15 MINUTE), reset_attempts=0 WHERE id=?', [codeHash(u.id, code), u.id]);
    try {
      await sendMail({
        to: u.email, subject: `Your Vertex Health password reset code: ${code}`,
        text: `Hi ${u.name},\n\nYour password reset code is ${code}. It is valid for 15 minutes.\nIf you did not ask for this, you can ignore this email: your password has not changed.\n\nVertex Health`,
        html: `<p>Hi ${String(u.name).replace(/[<>&]/g, '')},</p><p>Your password reset code is:</p><p style="font-size:28px;font-weight:800;letter-spacing:6px">${code}</p><p>It is valid for 15 minutes. If you did not ask for this, ignore this email: your password has not changed.</p><p>Vertex Health</p>`,
      });
    } catch (e) { console.error('Reset email failed:', e.message); }
  }
  res.json({ ok: true, message: 'If this number has an account with a recovery email, we have sent a 6-digit code to it. The code is valid for 15 minutes.' });
}));

r.post('/customer/reset-password', wrap(async (req, res) => {
  const { phone, code } = req.body || {};
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  const next = okPassword(req.body?.new_password);
  const bad = new HttpError(400, 'That code is not correct or has expired. Please request a new one.');
  const [u] = await q('SELECT id, reset_code_hash, reset_attempts, (reset_code_expires > NOW()) live FROM users WHERE phone=?', [phone]);
  if (!u?.reset_code_hash || !u.live || u.reset_attempts >= 5) throw bad;
  const given = Buffer.from(codeHash(u.id, String(code ?? '').trim()), 'hex'), real = Buffer.from(u.reset_code_hash, 'hex');
  if (given.length !== real.length || !crypto.timingSafeEqual(given, real)) { await q('UPDATE users SET reset_attempts = reset_attempts + 1 WHERE id=?', [u.id]); throw bad; }
  await q('UPDATE users SET password_hash=?, reset_code_hash=NULL, reset_code_expires=NULL, reset_attempts=0 WHERE id=?', [await bcrypt.hash(next, 10), u.id]);
  res.json({ ok: true, message: 'Password updated. You can sign in now.' });
}));

// 2) Order details: for customers without a recovery email. Needs the mobile number + a previous order number + that order's pincode.
r.post('/customer/recover-with-order', wrap(async (req, res) => {
  const { phone, order_number, pincode } = req.body || {};
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  const next = okPassword(req.body?.new_password);
  if (orderRecoverLimit.blocked(phone)) throw new HttpError(429, 'Too many wrong attempts for this number. Please try again after an hour.');
  const [u] = await q('SELECT id FROM users WHERE phone=? AND password_hash IS NOT NULL', [phone]);
  const [match] = u ? await q('SELECT 1 FROM orders WHERE customer_phone=? AND order_number=? AND pincode=? LIMIT 1', [phone, clean(order_number, 20).toUpperCase(), clean(pincode, 6)]) : [];
  if (!u || !match) { orderRecoverLimit.hit(phone); throw new HttpError(400, 'These details do not match our records. Check the order number on your bill or WhatsApp message and the pincode it was delivered to.'); }
  orderRecoverLimit.clear(phone);
  await q('UPDATE users SET password_hash=?, reset_code_hash=NULL, reset_code_expires=NULL, reset_attempts=0 WHERE id=?', [await bcrypt.hash(next, 10), u.id]);
  res.json({ ok: true, message: 'Password updated. You can sign in now.' });
}));

// Logged-in customers: change password, and save / change the recovery email (needs the current password)
r.post('/customer/change-password', requireCustomer, wrap(async (req, res) => {
  const { current_password } = req.body || {};
  const next = okPassword(req.body?.new_password);
  const [u] = await q('SELECT * FROM users WHERE id=?', [req.customer.uid]);
  if (!u?.password_hash || !(await bcrypt.compare(String(current_password || ''), u.password_hash))) throw new HttpError(401, 'Your current password is not correct');
  if (next === String(current_password)) throw new HttpError(400, 'Please choose a password different from the current one');
  await q('UPDATE users SET password_hash=?, reset_code_hash=NULL, reset_code_expires=NULL WHERE id=?', [await bcrypt.hash(next, 10), u.id]);
  res.json({ ok: true, message: 'Password updated' });
}));

r.post('/customer/email', requireCustomer, wrap(async (req, res) => {
  const email = cleanEmail(req.body?.email);
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address');
  const [u] = await q('SELECT * FROM users WHERE id=?', [req.customer.uid]);
  if (!u?.password_hash || !(await bcrypt.compare(String(req.body?.current_password || ''), u.password_hash))) throw new HttpError(401, 'Your current password is not correct');
  await q('UPDATE users SET email=? WHERE id=?', [email, u.id]);
  res.json({ ok: true, email_masked: maskEmail(email) });
}));

export default r;
