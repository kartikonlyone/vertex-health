import { Router } from 'express';
import { q, tx } from '../db.js';
import {
  PLANS, HttpError, wrap, istNow, addDays, isPhone, isPincode, clean, money, parseJSON,
  isActiveMember, calcCoupon, deliveryFee,
} from '../lib.js';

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

/* ---------- Store config ---------- */
r.get('/store-config', wrap(async (_req, res) => {
  const now = istNow();
  const tomorrow = addDays(now.date, 1);
  const s = await getSettings();
  const slots = await q('SELECT id,slot_label,cutoff_time,max_orders FROM delivery_slots WHERE is_active=1 ORDER BY cutoff_time');
  const booked = await q(
    `SELECT delivery_date d, delivery_slot l, COUNT(*) c FROM orders
     WHERE delivery_date IN (?,?) AND order_status NOT IN ('Cancelled','RTO') GROUP BY delivery_date, delivery_slot`,
    [now.date, tomorrow]);
  const slotBooked = {};
  booked.forEach((b) => { slotBooked[`${b.d}|${b.l}`] = Number(b.c); });
  res.json({
    is_store_open: !!s.is_store_open,
    announcement_text: s.announcement_text,
    serviceable_pincodes: s.serviceable_pincodes,
    whatsapp_number: s.whatsapp_number,
    delivery_fee: s.delivery_fee,
    free_delivery_min: s.free_delivery_min,
    member_free_delivery_min: s.member_free_delivery_min,
    plans: Object.entries(PLANS).map(([name, p]) => ({ name, price: p.price, days: p.days })),
    server_time: now,
    tomorrow,
    slots: slots.map((sl) => ({ ...sl, booked_today: slotBooked[`${now.date}|${sl.slot_label}`] || 0, booked_tomorrow: slotBooked[`${tomorrow}|${sl.slot_label}`] || 0 })),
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

r.post('/reviews', wrap(async (req, res) => {
  const { product_id, phone, rating, comment, name } = req.body;
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  const rt = Number(rating);
  if (!Number.isInteger(rt) || rt < 1 || rt > 5) throw new HttpError(400, 'Rating must be 1 to 5');
  const bought = await q(
    `SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id=o.id
     WHERE o.customer_phone=? AND oi.product_id=? AND o.order_status='Delivered' LIMIT 1`, [phone, product_id]);
  if (!bought.length) throw new HttpError(403, 'Only customers with a delivered order of this product can review it');
  const [u] = await q('SELECT name FROM users WHERE phone=?', [phone]);
  await q(
    `INSERT INTO reviews (product_id,user_name,customer_phone,rating,comment,is_verified) VALUES (?,?,?,?,?,1)
     ON DUPLICATE KEY UPDATE rating=VALUES(rating), comment=VALUES(comment)`,
    [product_id, clean(name || u?.name || 'Customer', 60), phone, rt, clean(comment, 1000)]);
  res.json({ ok: true, message: 'Thanks for your review!' });
}));

/* ---------- Members / coupons ---------- */
r.post('/members/verify', wrap(async (req, res) => {
  const { phone } = req.body;
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  const [u] = await q('SELECT name,is_member,membership_plan,membership_expiry FROM users WHERE phone=?', [phone]);
  const active = isActiveMember(u, istNow().date);
  if (!active) return res.json({ is_member: false });
  res.json({ is_member: true, name: u.name, plan: u.membership_plan, expiry: u.membership_expiry });
}));

r.post('/coupons/validate', wrap(async (req, res) => {
  const code = clean(req.body.code, 40).toUpperCase();
  const subtotal = Number(req.body.subtotal) || 0;
  const [c] = await q('SELECT * FROM coupons WHERE code=?', [code]);
  const discount = calcCoupon(c, subtotal, istNow().date);
  res.json({ valid: true, code, discount, discount_type: c.discount_type, discount_value: c.discount_value, min_order_amount: c.min_order_amount });
}));

/* ---------- Place order ---------- */
r.post('/orders', wrap(async (req, res) => {
  const b = req.body || {};
  const name = clean(b.name, 120), address = clean(b.address, 500), landmark = clean(b.landmark, 200);
  if (name.length < 2) throw new HttpError(400, 'Please enter your name');
  if (!isPhone(b.phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  if (!isPincode(b.pincode)) throw new HttpError(400, 'Enter a valid 6-digit pincode');
  if (address.length < 8) throw new HttpError(400, 'Please enter your full address');
  const payment = b.payment_mode === 'UPI on Delivery' ? 'UPI on Delivery' : 'COD';
  const planName = b.plan && PLANS[b.plan] ? b.plan : null;

  // merge duplicate lines
  const lines = new Map();
  for (const it of Array.isArray(b.items) ? b.items : []) {
    const id = Number(it.product_id), qty = Math.floor(Number(it.qty));
    if (!id || !qty || qty < 1) continue;
    lines.set(id, Math.min(10, (lines.get(id) || 0) + qty));
  }
  if (!lines.size) throw new HttpError(400, 'Your cart is empty');

  const order = await tx(async (conn) => {
    const Q = async (sql, p = []) => (await conn.query(sql, p))[0];
    const now = istNow();
    const settings = await getSettings(conn);
    if (!settings.is_store_open) throw new HttpError(403, 'The store is currently closed. Please try again later.');
    if (!settings.serviceable_pincodes.includes(String(b.pincode))) throw new HttpError(400, `Sorry, we don't deliver to ${b.pincode} yet.`);

    // slot validation (cutoff + capacity)
    const [slot] = await Q('SELECT * FROM delivery_slots WHERE id=? AND is_active=1 FOR UPDATE', [Number(b.slot_id)]);
    if (!slot) throw new HttpError(400, 'Please choose a delivery slot');
    const dd = String(b.delivery_date);
    if (dd !== now.date && dd !== addDays(now.date, 1)) throw new HttpError(400, 'Delivery is available for today or tomorrow only');
    if (dd === now.date && now.time >= slot.cutoff_time) throw new HttpError(400, 'This slot has closed for today. Please pick another slot.');
    const [{ c }] = await Q(`SELECT COUNT(*) c FROM orders WHERE delivery_date=? AND delivery_slot=? AND order_status NOT IN ('Cancelled','RTO')`, [dd, slot.slot_label]);
    if (c >= slot.max_orders) throw new HttpError(400, 'This slot is full. Please pick another slot.');

    // products: authoritative prices from DB
    const ids = [...lines.keys()];
    const prods = await Q('SELECT * FROM products WHERE id IN (?) FOR UPDATE', [ids]);
    const byId = new Map(prods.map((p) => [p.id, p]));
    const [user] = await Q('SELECT * FROM users WHERE phone=? FOR UPDATE', [b.phone]);
    const memberNow = isActiveMember(user, now.date);
    const memberPricing = memberNow || !!planName;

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

    let discount = 0, couponCode = null;
    if (b.coupon_code) {
      couponCode = clean(b.coupon_code, 40).toUpperCase();
      const [cp] = await Q('SELECT * FROM coupons WHERE code=?', [couponCode]);
      discount = calcCoupon(cp, sSell, now.date);
    }
    const fee = deliveryFee(settings, sSell, memberPricing);
    const delExp = Number(settings.delivery_cost_per_order);
    const planFee = planName ? PLANS[planName].price : 0;
    const total = money(sSell - discount + fee + planFee);
    const profit = money(sSell - discount - sCost + fee - delExp);

    // user upsert
    let userId = user?.id;
    if (user) {
      await Q('UPDATE users SET name=?, address=?, landmark=?, pincode=? WHERE id=?', [name, address, landmark, b.pincode, user.id]);
    } else {
      userId = (await Q('INSERT INTO users (name,phone,address,landmark,pincode) VALUES (?,?,?,?,?)', [name, b.phone, address, landmark, b.pincode])).insertId;
    }

    // order number
    let orderNumber, orderId;
    for (let i = 0; i < 5; i++) {
      orderNumber = 'VH' + now.date.replaceAll('-', '').slice(2) + Math.random().toString(36).slice(2, 6).toUpperCase();
      try {
        orderId = (await Q(
          `INSERT INTO orders (order_number,user_id,customer_name,customer_phone,delivery_address,landmark,pincode,delivery_date,delivery_slot,
            subtotal_mrp,subtotal_selling,discount_amount,coupon_code,total_cost,delivery_fee,delivery_expense,membership_plan,membership_fee,member_pricing,total_payable,net_profit,payment_mode)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [orderNumber, userId, name, b.phone, address, landmark, b.pincode, dd, slot.slot_label, sMrp, sSell, discount, couponCode, sCost, fee, delExp,
           planName, planFee, memberPricing ? 1 : 0, total, profit, payment])).insertId;
        break;
      } catch (e) { if (e.code !== 'ER_DUP_ENTRY' || i === 4) throw e; }
    }
    for (const it of items) {
      await Q('INSERT INTO order_items (order_id,product_id,product_name,qty,unit_mrp,unit_cost_price,unit_sold_price) VALUES (?,?,?,?,?,?,?)', [orderId, it.id, it.name, it.qty, it.mrp, it.cost, it.price]);
      await Q('UPDATE products SET stock_qty = stock_qty - ? WHERE id=?', [it.qty, it.id]);
    }

    // membership activation / extension
    let membership = null;
    if (planName) {
      const plan = PLANS[planName];
      const base = memberNow ? user.membership_expiry : now.date;
      const start = memberNow ? addDays(user.membership_expiry, 1) : now.date;
      const end = addDays(base, plan.days);
      await Q('INSERT INTO memberships (user_id,order_id,plan_name,amount_paid,start_date,end_date,prev_expiry,status) VALUES (?,?,?,?,?,?,?,?)',
        [userId, orderId, planName, plan.price, start, end, user?.membership_expiry || null, 'Active']);
      await Q('UPDATE users SET is_member=1, membership_plan=?, membership_expiry=? WHERE id=?', [planName, end, userId]);
      membership = { plan: planName, expiry: end };
    }

    return {
      order_number: orderNumber, delivery_date: dd, delivery_slot: slot.slot_label,
      customer_name: name, customer_phone: b.phone, delivery_address: address, landmark, pincode: b.pincode,
      items: items.map((i) => ({ product_id: i.id, product_name: i.name, qty: i.qty, unit_mrp: i.mrp, unit_sold_price: i.price })),
      subtotal_mrp: sMrp, subtotal_selling: sSell, discount_amount: discount, coupon_code: couponCode, delivery_fee: fee,
      membership_plan: planName, membership_fee: planFee, member_pricing: memberPricing, total_payable: total, payment_mode: payment,
      order_status: 'Pending', created_at: `${now.date} ${now.time}`, membership,
    };
  });
  res.status(201).json(order);
}));

/* ---------- Customer: profile + history + bills ---------- */
r.get('/orders/customer/:phone', wrap(async (req, res) => {
  const phone = req.params.phone;
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid 10-digit mobile number');
  const now = istNow();
  const [u] = await q('SELECT id,name,phone,address,landmark,pincode,is_member,membership_plan,membership_expiry FROM users WHERE phone=?', [phone]);
  const orders = await q(
    `SELECT id,order_number,customer_name,customer_phone,delivery_address,landmark,pincode,delivery_date,delivery_slot,subtotal_mrp,subtotal_selling,discount_amount,coupon_code,
            delivery_fee,membership_plan,membership_fee,member_pricing,total_payable,payment_mode,order_status,created_at
     FROM orders WHERE customer_phone=? ORDER BY id DESC LIMIT 50`, [phone]);
  if (orders.length) {
    const its = await q('SELECT order_id,product_id,product_name,qty,unit_mrp,unit_sold_price FROM order_items WHERE order_id IN (?)', [orders.map((o) => o.id)]);
    orders.forEach((o) => { o.items = its.filter((i) => i.order_id === o.id); });
  }
  res.json({
    profile: u ? { ...u, is_member: isActiveMember(u, now.date), is_member_raw: !!u.is_member } : null,
    orders,
  });
}));

export default r;
