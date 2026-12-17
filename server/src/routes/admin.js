import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { q, tx } from '../db.js';
import { adminLogin, requireAdmin } from '../auth.js';
import { PLANS, HttpError, wrap, istNow, addDays, isPhone, clean, money, parseJSON } from '../lib.js';

const r = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(__dirname, '..', '..', 'uploads');

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => (/^image\/(jpeg|png|webp)$/.test(file.mimetype) ? cb(null, true) : cb(new HttpError(400, 'Only JPG, PNG or WEBP images are allowed'))),
});

r.post('/login', wrap(async (req, res) => {
  res.json({ token: adminLogin(req.body.username, req.body.password) });
}));

r.use(requireAdmin);
r.get('/me', (req, res) => res.json({ ok: true, admin: req.admin.u }));

/* ---------- Analytics ---------- */
r.get('/analytics', wrap(async (req, res) => {
  const now = istNow();
  const range = ['today', '7d', '30d', 'all'].includes(req.query.range) ? req.query.range : '7d';
  const from = range === 'today' ? now.date : range === '7d' ? addDays(now.date, -6) : range === '30d' ? addDays(now.date, -29) : '2000-01-01';
  const days = range === 'all' ? 30 : { today: 1, '7d': 7, '30d': 30 }[range];

  const [o] = await q(
    `SELECT
       COALESCE(SUM(CASE WHEN order_status NOT IN ('Cancelled','RTO') THEN subtotal_selling-discount_amount+delivery_fee END),0) gmv,
       COALESCE(SUM(CASE WHEN order_status='Delivered' THEN subtotal_selling-discount_amount+delivery_fee END),0) delivered_sales,
       COALESCE(SUM(CASE WHEN order_status='Delivered' THEN net_profit END),0) product_profit,
       COALESCE(SUM(CASE WHEN order_status='RTO' THEN delivery_expense END),0) rto_loss,
       SUM(order_status NOT IN ('Cancelled','RTO')) orders_count,
       SUM(order_status='Delivered') delivered_count,
       SUM(order_status='RTO') rto_count,
       SUM(order_status IN ('Pending','Packed','Out for Delivery')) open_count
     FROM orders WHERE DATE(created_at) >= ?`, [from]);
  const [m] = await q(`SELECT COALESCE(SUM(amount_paid),0) rev FROM memberships WHERE status<>'Cancelled' AND start_date >= ?`, [from]);
  // Delivery-category expenses are excluded: per-order delivery cost is already inside each order's net_profit.
  const [e] = await q(`SELECT COALESCE(SUM(amount),0) exp FROM expenses WHERE expense_date >= ? AND category<>'Delivery'`, [from]);
  const [mem] = await q('SELECT COUNT(*) c FROM users WHERE is_member=1 AND membership_expiry >= ?', [now.date]);
  const [exp] = await q('SELECT COUNT(*) c FROM products WHERE is_active=1 AND stock_qty>0 AND expiry_date IS NOT NULL AND expiry_date <= ?', [addDays(now.date, 60)]);
  const [low] = await q('SELECT COUNT(*) c FROM products WHERE is_active=1 AND stock_qty < 5');
  const expiring = await q(
    `SELECT id,name,batch_no,expiry_date,stock_qty FROM products WHERE is_active=1 AND stock_qty>0 AND expiry_date IS NOT NULL AND expiry_date <= ? ORDER BY expiry_date LIMIT 10`, [addDays(now.date, 60)]);

  const dayRows = await q(
    `SELECT DATE(created_at) d,
       SUM(CASE WHEN order_status NOT IN ('Cancelled','RTO') THEN subtotal_selling-discount_amount+delivery_fee ELSE 0 END) sales,
       SUM(CASE WHEN order_status='Delivered' THEN net_profit WHEN order_status='RTO' THEN -delivery_expense ELSE 0 END) profit
     FROM orders WHERE DATE(created_at) >= ? GROUP BY DATE(created_at)`, [range === 'all' ? addDays(now.date, -29) : from]);
  const map = new Map(dayRows.map((x) => [x.d, x]));
  const chart = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(now.date, -i);
    const x = map.get(d);
    chart.push({ date: d, sales: money(x?.sales || 0), profit: money(x?.profit || 0) });
  }

  const productProfit = money(o.product_profit), memberRev = money(m.rev), expenses = money(e.exp), rto = money(o.rto_loss);
  res.json({
    range, gmv: money(o.gmv), delivered_sales: money(o.delivered_sales), product_profit: productProfit, membership_revenue: memberRev,
    expenses, rto_loss: rto, net_profit: money(productProfit + memberRev - expenses - rto),
    orders_count: Number(o.orders_count || 0), delivered_count: Number(o.delivered_count || 0), rto_count: Number(o.rto_count || 0), open_orders: Number(o.open_count || 0),
    active_members: mem.c, expiring_soon_count: exp.c, low_stock_count: low.c, expiring_products: expiring, chart,
  });
}));

/* ---------- Products ---------- */
const CATS = ['Skincare', 'Baby Care', 'Medical Devices', 'Ortho & Hygiene', 'Wellness'];
function productFromBody(req) {
  const b = req.body;
  const p = {
    name: clean(b.name, 200), brand: clean(b.brand, 100), category: b.category,
    mrp: Number(b.mrp), cost_price: Number(b.cost_price), selling_price: Number(b.selling_price), member_price: Number(b.member_price),
    stock_qty: Math.max(0, Math.floor(Number(b.stock_qty) || 0)),
    batch_no: clean(b.batch_no, 60) || null, expiry_date: b.expiry_date || null,
    is_active: b.is_active === false || b.is_active === 'false' || b.is_active === '0' || b.is_active === 0 ? 0 : 1,
  };
  if (!p.name || !p.brand) throw new HttpError(400, 'Name and brand are required');
  if (!CATS.includes(p.category)) throw new HttpError(400, 'Invalid category');
  for (const k of ['mrp', 'cost_price', 'selling_price', 'member_price']) if (!(p[k] >= 0) || Number.isNaN(p[k])) throw new HttpError(400, `Invalid ${k}`);
  if (!(p.member_price <= p.selling_price && p.selling_price <= p.mrp)) throw new HttpError(400, 'Prices must satisfy: Member price <= Selling price <= MRP');
  let hl = b.highlights;
  if (typeof hl === 'string') { const j = parseJSON(hl, null); hl = Array.isArray(j) ? j : hl.split('\n'); }
  p.highlights = JSON.stringify((hl || []).map((x) => clean(x, 160)).filter(Boolean).slice(0, 8));
  const url = String(b.image_url ?? '').trim();
  if (url && !/^(https:\/\/|http:\/\/|\/img\/|\/uploads\/)/i.test(url)) throw new HttpError(400, 'Image link must start with https://');
  if (url.length > 1000) throw new HttpError(400, 'Image link is too long (max 1000 characters)');
  p.image_url = req.file ? `/uploads/${req.file.filename}` : url || null;
  p.image_given = req.file ? true : b.image_url !== undefined; // false => leave current image untouched
  return p;
}

r.get('/products', wrap(async (_req, res) => {
  const rows = await q(`SELECT p.*, rv.avg_rating, rv.review_count FROM products p LEFT JOIN (SELECT product_id, ROUND(AVG(rating),1) avg_rating, COUNT(*) review_count FROM reviews GROUP BY product_id) rv ON rv.product_id=p.id ORDER BY p.created_at DESC, p.id DESC`);
  res.json(rows.map((p) => ({ ...p, highlights: parseJSON(p.highlights, []), gallery_images: parseJSON(p.gallery_images, []) })));
}));
r.post('/products', upload.single('image'), wrap(async (req, res) => {
  const p = productFromBody(req);
  const out = await q(
    `INSERT INTO products (name,brand,category,image_url,gallery_images,highlights,mrp,cost_price,selling_price,member_price,stock_qty,batch_no,expiry_date,is_active)
     VALUES (?,?,?,?,'[]',?,?,?,?,?,?,?,?,?)`,
    [p.name, p.brand, p.category, p.image_url, p.highlights, p.mrp, p.cost_price, p.selling_price, p.member_price, p.stock_qty, p.batch_no, p.expiry_date, p.is_active]);
  res.status(201).json({ id: out.insertId });
}));
r.put('/products/:id', upload.single('image'), wrap(async (req, res) => {
  const p = productFromBody(req);
  const [old] = await q('SELECT image_url FROM products WHERE id=?', [req.params.id]);
  if (!old) throw new HttpError(404, 'Product not found');
  const newImage = p.image_given ? p.image_url : old.image_url; // empty link now really removes the image
  await q(
    `UPDATE products SET name=?,brand=?,category=?,image_url=?,highlights=?,mrp=?,cost_price=?,selling_price=?,member_price=?,stock_qty=?,batch_no=?,expiry_date=?,is_active=? WHERE id=?`,
    [p.name, p.brand, p.category, newImage, p.highlights, p.mrp, p.cost_price, p.selling_price, p.member_price, p.stock_qty, p.batch_no, p.expiry_date, p.is_active, req.params.id]);
  if (old.image_url && old.image_url.startsWith('/uploads/') && old.image_url !== newImage) fs.unlink(path.join(uploadDir, path.basename(old.image_url)), () => {});
  res.json({ ok: true });
}));
// Quick show/hide switch: touches only is_active (no full-form validation)
r.patch('/products/:id', wrap(async (req, res) => {
  const out = await q('UPDATE products SET is_active=? WHERE id=?', [req.body.is_active ? 1 : 0, req.params.id]);
  if (!out.affectedRows) throw new HttpError(404, 'Product not found');
  res.json({ ok: true });
}));
r.delete('/products/:id', wrap(async (req, res) => {
  const [used] = await q('SELECT COUNT(*) c FROM order_items WHERE product_id=?', [req.params.id]);
  if (used.c > 0) {
    await q('UPDATE products SET is_active=0 WHERE id=?', [req.params.id]);
    return res.json({ ok: true, deactivated: true, message: 'Product has past orders, so it was hidden instead of deleted.' });
  }
  await q('DELETE FROM products WHERE id=?', [req.params.id]);
  res.json({ ok: true });
}));

/* ---------- Orders ---------- */
const STATUSES = ['Pending', 'Packed', 'Out for Delivery', 'Delivered', 'Cancelled', 'RTO'];
r.get('/orders', wrap(async (req, res) => {
  const { status, date, slot, sort } = req.query;
  const where = ['1=1']; const params = [];
  if (status && status !== 'All') { where.push('order_status=?'); params.push(status); }
  if (date) { where.push('delivery_date=?'); params.push(date); }
  if (slot && slot !== 'All') { where.push('delivery_slot=?'); params.push(slot); }
  const order = sort === 'landmark' ? 'landmark, pincode, id' : sort === 'pincode' ? 'pincode, landmark, id' : 'id DESC';
  const paged = !!req.query.page; let total = 0, pages = 1, page = 1, orders;
  if (paged) {
    const limit = Math.min(50, Math.max(5, Number(req.query.limit) || 12));
    [{ c: total }] = await q(`SELECT COUNT(*) c FROM orders WHERE ${where.join(' AND ')}`, params);
    pages = Math.max(1, Math.ceil(total / limit)); page = Math.min(pages, Math.max(1, Number(req.query.page) || 1));
    orders = await q(`SELECT * FROM orders WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]);
  } else orders = await q(`SELECT * FROM orders WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 500`, params);
  if (orders.length) {
    const its = await q('SELECT * FROM order_items WHERE order_id IN (?)', [orders.map((o) => o.id)]);
    orders.forEach((o) => { o.items = its.filter((i) => i.order_id === o.id); });
  }
  res.json(paged ? { items: orders, total, page, pages } : orders);
}));

r.patch('/orders/:id', wrap(async (req, res) => {
  const status = req.body.order_status;
  if (!STATUSES.includes(status)) throw new HttpError(400, 'Invalid status');
  const hasCost = req.body.delivery_expense !== undefined && req.body.delivery_expense !== '' && req.body.delivery_expense !== null;
  const cost = Number(req.body.delivery_expense);
  if (hasCost && !(cost >= 0 && cost <= 5000)) throw new HttpError(400, 'Enter a valid delivery cost');
  const out = await tx(async (conn) => {
    const Q = async (sql, p = []) => (await conn.query(sql, p))[0];
    const [o] = await Q('SELECT * FROM orders WHERE id=? FOR UPDATE', [req.params.id]);
    if (!o) throw new HttpError(404, 'Order not found');
    const wasFinalBad = ['Cancelled', 'RTO'].includes(o.order_status);
    const goingBad = ['Cancelled', 'RTO'].includes(status);
    if (wasFinalBad && status !== o.order_status) throw new HttpError(400, `A ${o.order_status} order cannot be reopened. Ask the customer to place a new order.`);
    if (o.order_status === 'Delivered' && status !== 'Delivered') throw new HttpError(400, 'A delivered order cannot be changed');
    if (!wasFinalBad && goingBad) {
      const items = await Q('SELECT product_id,qty FROM order_items WHERE order_id=?', [o.id]);
      for (const it of items) if (it.product_id) await Q('UPDATE products SET stock_qty = stock_qty + ? WHERE id=?', [it.qty, it.product_id]);
      // Membership bought with this order is revoked, previous expiry restored
      const [ms] = await Q(`SELECT * FROM memberships WHERE order_id=? AND status='Active' FOR UPDATE`, [o.id]);
      if (ms) {
        await Q(`UPDATE memberships SET status='Cancelled' WHERE id=?`, [ms.id]);
        await Q('UPDATE users SET is_member=?, membership_plan=?, membership_expiry=? WHERE id=?',
          [ms.prev_expiry && ms.prev_expiry >= istNow().date ? 1 : 0, ms.prev_expiry ? 'Restored' : null, ms.prev_expiry, ms.user_id]);
      }
    }
    await Q('UPDATE orders SET order_status=? WHERE id=?', [status, o.id]);
    // Delivery cost entered by admin is deducted from this order's net profit
    if (hasCost && ['Out for Delivery', 'Delivered', 'RTO'].includes(status)) {
      const net = money(Number(o.subtotal_selling) - Number(o.discount_amount) - Number(o.total_cost) + Number(o.delivery_fee) - cost);
      await Q('UPDATE orders SET delivery_expense=?, net_profit=? WHERE id=?', [cost, net, o.id]);
    }
    return { ok: true, order_status: status };
  });
  res.json(out);
}));

/* ---------- Reviews (admin moderation) ---------- */
r.get('/reviews', wrap(async (req, res) => {
  const where = req.query.product_id ? 'WHERE rv.product_id = ?' : '';
  res.json(await q(
    `SELECT rv.id, rv.product_id, p.name product_name, rv.user_name, rv.customer_phone, rv.rating, rv.comment, rv.is_verified, rv.is_admin, rv.admin_reply, rv.replied_at, rv.created_at
     FROM reviews rv JOIN products p ON p.id = rv.product_id ${where} ORDER BY rv.created_at DESC LIMIT 200`, req.query.product_id ? [req.query.product_id] : []));
}));
// Store team rating (clearly labelled "Vertex Health Team", never shown as a customer)
r.post('/reviews', wrap(async (req, res) => {
  const { product_id, rating, comment, name } = req.body;
  const rt = Number(rating);
  if (!Number.isInteger(rt) || rt < 1 || rt > 5) throw new HttpError(400, 'Rating must be 1 to 5');
  const [p] = await q('SELECT id FROM products WHERE id=?', [product_id]);
  if (!p) throw new HttpError(404, 'Product not found');
  await q('INSERT INTO reviews (product_id,user_name,customer_phone,rating,comment,is_verified,is_admin) VALUES (?,?,?,?,?,0,1)',
    [product_id, clean(name, 60) || 'Vertex Health Team', `admin-${Date.now()}`, rt, clean(comment, 1000)]);
  res.status(201).json({ ok: true });
}));
r.patch('/reviews/:id', wrap(async (req, res) => {
  const reply = clean(req.body.admin_reply, 1000);
  const out = await q('UPDATE reviews SET admin_reply=?, replied_at=? WHERE id=?', [reply || null, reply ? new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 19).replace('T', ' ') : null, req.params.id]);
  if (!out.affectedRows) throw new HttpError(404, 'Review not found');
  res.json({ ok: true });
}));
r.delete('/reviews/:id', wrap(async (req, res) => { await q('DELETE FROM reviews WHERE id=?', [req.params.id]); res.json({ ok: true }); }));

/* ---------- Slots ---------- */
r.get('/slots', wrap(async (_req, res) => res.json(await q('SELECT * FROM delivery_slots ORDER BY cutoff_time'))));
r.post('/slots', wrap(async (req, res) => {
  const { id, slot_label, cutoff_time, max_orders, is_active } = req.body;
  const label = clean(slot_label, 100);
  if (!label || !/^\d{2}:\d{2}(:\d{2})?$/.test(cutoff_time || '')) throw new HttpError(400, 'Slot label and cutoff time (HH:MM) are required');
  const cut = cutoff_time.length === 5 ? `${cutoff_time}:00` : cutoff_time;
  const max = Math.max(1, Math.floor(Number(max_orders) || 30)); const act = is_active === false ? 0 : 1;
  if (id) await q('UPDATE delivery_slots SET slot_label=?,cutoff_time=?,max_orders=?,is_active=? WHERE id=?', [label, cut, max, act, id]);
  else await q('INSERT INTO delivery_slots (slot_label,cutoff_time,max_orders,is_active) VALUES (?,?,?,?)', [label, cut, max, act]);
  res.json({ ok: true });
}));
r.delete('/slots/:id', wrap(async (req, res) => { await q('DELETE FROM delivery_slots WHERE id=?', [req.params.id]); res.json({ ok: true }); }));

/* ---------- Stock alerts ---------- */
r.get('/stock-alerts', wrap(async (_req, res) => res.json(await q(
  `SELECT a.id,a.customer_phone,a.is_notified,a.created_at,p.id product_id,p.name product_name,p.stock_qty
   FROM stock_alerts a JOIN products p ON p.id=a.product_id ORDER BY a.is_notified, a.created_at DESC`))));
r.patch('/stock-alerts/:id', wrap(async (req, res) => { await q('UPDATE stock_alerts SET is_notified=? WHERE id=?', [req.body.is_notified ? 1 : 0, req.params.id]); res.json({ ok: true }); }));

/* ---------- Members / CRM ---------- */
r.get('/members', wrap(async (_req, res) => {
  const now = istNow();
  const rows = await q(
    `SELECT u.*, (SELECT COUNT(*) FROM orders o WHERE o.customer_phone=u.phone AND o.order_status='Delivered') delivered_orders,
            (SELECT COALESCE(SUM(total_payable),0) FROM orders o WHERE o.customer_phone=u.phone AND o.order_status='Delivered') lifetime_value
     FROM users u ORDER BY u.is_member DESC, u.membership_expiry, u.created_at DESC`);
  res.json(rows.map((u) => ({
    ...u, active: !!u.is_member && !!u.membership_expiry && u.membership_expiry >= now.date,
    days_left: u.membership_expiry ? Math.round((new Date(u.membership_expiry) - new Date(now.date)) / 864e5) : null,
  })));
}));
r.post('/members', wrap(async (req, res) => {
  const { phone, name, plan, amount_paid } = req.body;
  if (!isPhone(phone)) throw new HttpError(400, 'Valid 10-digit phone required');
  if (!PLANS[plan]) throw new HttpError(400, 'Invalid plan');
  const out = await tx(async (conn) => {
    const Q = async (sql, p = []) => (await conn.query(sql, p))[0];
    const now = istNow();
    let [u] = await Q('SELECT * FROM users WHERE phone=? FOR UPDATE', [phone]);
    if (!u) {
      if (clean(name).length < 2) throw new HttpError(400, 'New customer: name is required');
      const id = (await Q('INSERT INTO users (name,phone) VALUES (?,?)', [clean(name, 120), phone])).insertId;
      [u] = await Q('SELECT * FROM users WHERE id=?', [id]);
    }
    const active = u.is_member && u.membership_expiry && u.membership_expiry >= now.date;
    const base = active ? u.membership_expiry : now.date;
    const end = addDays(base, PLANS[plan].days);
    await Q('INSERT INTO memberships (user_id,plan_name,amount_paid,start_date,end_date,prev_expiry,status) VALUES (?,?,?,?,?,?,?)',
      [u.id, plan, amount_paid === '' || amount_paid == null ? PLANS[plan].price : Number(amount_paid), active ? addDays(base, 1) : now.date, end, u.membership_expiry || null, 'Active']);
    await Q('UPDATE users SET is_member=1, membership_plan=?, membership_expiry=? WHERE id=?', [plan, end, u.id]);
    return { ok: true, expiry: end };
  });
  res.json(out);
}));

/* ---------- Expenses ---------- */
r.get('/expenses', wrap(async (_req, res) => res.json(await q('SELECT * FROM expenses ORDER BY expense_date DESC, id DESC LIMIT 200'))));
r.post('/expenses', wrap(async (req, res) => {
  const { title, category, amount, expense_date } = req.body;
  if (!clean(title) || !(Number(amount) > 0)) throw new HttpError(400, 'Title and a positive amount are required');
  const cat = ['Delivery', 'Packaging', 'Marketing', 'Misc'].includes(category) ? category : 'Misc';
  await q('INSERT INTO expenses (title,category,amount,expense_date) VALUES (?,?,?,?)', [clean(title, 200), cat, Number(amount), expense_date || istNow().date]);
  res.status(201).json({ ok: true });
}));
r.delete('/expenses/:id', wrap(async (req, res) => { await q('DELETE FROM expenses WHERE id=?', [req.params.id]); res.json({ ok: true }); }));

/* ---------- Coupons ---------- */
r.get('/coupons', wrap(async (_req, res) => res.json(await q('SELECT * FROM coupons ORDER BY id DESC'))));
r.post('/coupons', wrap(async (req, res) => {
  const b = req.body; const code = clean(b.code, 40).toUpperCase().replace(/\s/g, '');
  if (!code || !['FLAT', 'PERCENT'].includes(b.discount_type) || !(Number(b.discount_value) > 0)) throw new HttpError(400, 'Code, type and value are required');
  if (b.discount_type === 'PERCENT' && Number(b.discount_value) > 90) throw new HttpError(400, 'Percent discount too high');
  try {
    await q('INSERT INTO coupons (code,discount_type,discount_value,min_order_amount,is_active,expiry_date) VALUES (?,?,?,?,1,?)',
      [code, b.discount_type, Number(b.discount_value), Number(b.min_order_amount) || 0, b.expiry_date || null]);
  } catch (e) { if (e.code === 'ER_DUP_ENTRY') throw new HttpError(400, 'This coupon code already exists'); throw e; }
  res.status(201).json({ ok: true });
}));
r.patch('/coupons/:id', wrap(async (req, res) => { await q('UPDATE coupons SET is_active=? WHERE id=?', [req.body.is_active ? 1 : 0, req.params.id]); res.json({ ok: true }); }));
r.delete('/coupons/:id', wrap(async (req, res) => { await q('DELETE FROM coupons WHERE id=?', [req.params.id]); res.json({ ok: true }); }));

/* ---------- Store config ---------- */
r.get('/store-config', wrap(async (_req, res) => {
  const [s] = await q('SELECT * FROM store_settings WHERE id=1');
  res.json({ ...s, serviceable_pincodes: parseJSON(s.serviceable_pincodes, []) });
}));
r.put('/store-config', wrap(async (req, res) => {
  const b = req.body;
  const pins = (Array.isArray(b.serviceable_pincodes) ? b.serviceable_pincodes : String(b.serviceable_pincodes || '').split(/[\s,]+/)).map((x) => String(x).trim()).filter((x) => /^\d{6}$/.test(x));
  const wa = String(b.whatsapp_number || '').replace(/\D/g, '');
  if (wa.length < 10) throw new HttpError(400, 'Enter WhatsApp number with country code, e.g. 919876543210');
  const n = (v, d) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);
  await q(
    `UPDATE store_settings SET is_store_open=?, announcement_text=?, serviceable_pincodes=?, whatsapp_number=?, delivery_fee=?, free_delivery_min=?, member_free_delivery_min=?, delivery_cost_per_order=? WHERE id=1`,
    [b.is_store_open ? 1 : 0, clean(b.announcement_text, 300), JSON.stringify([...new Set(pins)]), wa, n(b.delivery_fee, 30), n(b.free_delivery_min, 399), n(b.member_free_delivery_min, 299), n(b.delivery_cost_per_order, 25)]);
  res.json({ ok: true });
}));

export default r;
