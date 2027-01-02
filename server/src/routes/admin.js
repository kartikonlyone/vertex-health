import { Router } from 'express';
import { q, tx } from '../db.js';
import { adminLogin, requireAdmin } from '../auth.js';
import { HttpError, wrap, istNow, addDays, isPhone, clean, money, parseJSON, isActiveMember } from '../lib.js';
import { upload, storeUploadedImage, removeLocalUpload, cloudinaryEnabled } from '../storage.js';
import { recalcOrder, activateMembershipIfReady, cancelOrderMembership, effQty, attachItems } from '../orderlib.js';
import { listPlans } from '../plans.js';

const r = Router();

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
       COALESCE(SUM(CASE WHEN order_status NOT IN ('Cancelled','RTO') THEN total_payable-membership_fee END),0) gmv,
       COALESCE(SUM(CASE WHEN order_status='Delivered' THEN total_payable-membership_fee END),0) delivered_sales,
       COALESCE(SUM(CASE WHEN order_status='Delivered' THEN net_profit END),0) product_profit,
       COALESCE(SUM(CASE WHEN order_status='RTO' THEN delivery_expense END),0) rto_loss,
       SUM(order_status NOT IN ('Cancelled','RTO')) orders_count,
       SUM(order_status='Delivered') delivered_count,
       SUM(order_status='RTO') rto_count,
       SUM(order_status IN ('Pending','Packed','Out for Delivery')) open_count
     FROM orders WHERE DATE(created_at) >= ?`, [from]);
  const [m] = await q(`SELECT COALESCE(SUM(amount_paid),0) rev FROM memberships WHERE status IN ('Active','Expired') AND start_date >= ?`, [from]);
  // Delivery-category expenses are excluded: per-order delivery cost is already inside each order's net_profit.
  const [e] = await q(`SELECT COALESCE(SUM(amount),0) exp FROM expenses WHERE expense_date >= ? AND category<>'Delivery'`, [from]);
  const [mem] = await q('SELECT COUNT(*) c FROM users WHERE is_member=1 AND membership_expiry >= ?', [now.date]);
  const [exp] = await q('SELECT COUNT(*) c FROM products WHERE is_active=1 AND stock_qty>0 AND expiry_date IS NOT NULL AND expiry_date <= ?', [addDays(now.date, 60)]);
  const [low] = await q('SELECT COUNT(*) c FROM products WHERE is_active=1 AND stock_qty < 5');
  const expiring = await q(
    `SELECT id,name,batch_no,expiry_date,stock_qty FROM products WHERE is_active=1 AND stock_qty>0 AND expiry_date IS NOT NULL AND expiry_date <= ? ORDER BY expiry_date LIMIT 10`, [addDays(now.date, 60)]);

  const dayRows = await q(
    `SELECT DATE(created_at) d,
       SUM(CASE WHEN order_status NOT IN ('Cancelled','RTO') THEN total_payable-membership_fee ELSE 0 END) sales,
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
  p.image_url = url || null;
  p.image_given = req.file ? true : b.image_url !== undefined; // false => leave current image untouched
  return p;
}

r.get('/products', wrap(async (_req, res) => {
  const rows = await q(`SELECT p.*, rv.avg_rating, rv.review_count FROM products p LEFT JOIN (SELECT product_id, ROUND(AVG(rating),1) avg_rating, COUNT(*) review_count FROM reviews GROUP BY product_id) rv ON rv.product_id=p.id ORDER BY p.created_at DESC, p.id DESC`);
  res.json(rows.map((p) => ({ ...p, highlights: parseJSON(p.highlights, []), gallery_images: parseJSON(p.gallery_images, []) })));
}));
r.post('/products', upload.single('image'), wrap(async (req, res) => {
  const p = productFromBody(req);
  if (req.file) p.image_url = await storeUploadedImage(req.file);
  const out = await q(
    `INSERT INTO products (name,brand,category,image_url,gallery_images,highlights,mrp,cost_price,selling_price,member_price,stock_qty,batch_no,expiry_date,is_active)
     VALUES (?,?,?,?,'[]',?,?,?,?,?,?,?,?,?)`,
    [p.name, p.brand, p.category, p.image_url, p.highlights, p.mrp, p.cost_price, p.selling_price, p.member_price, p.stock_qty, p.batch_no, p.expiry_date, p.is_active]);
  res.status(201).json({ id: out.insertId });
}));
r.put('/products/:id', upload.single('image'), wrap(async (req, res) => {
  const p = productFromBody(req);
  if (req.file) p.image_url = await storeUploadedImage(req.file);
  const [old] = await q('SELECT image_url FROM products WHERE id=?', [req.params.id]);
  if (!old) throw new HttpError(404, 'Product not found');
  const newImage = p.image_given ? p.image_url : old.image_url; // empty link now really removes the image
  await q(
    `UPDATE products SET name=?,brand=?,category=?,image_url=?,highlights=?,mrp=?,cost_price=?,selling_price=?,member_price=?,stock_qty=?,batch_no=?,expiry_date=?,is_active=? WHERE id=?`,
    [p.name, p.brand, p.category, newImage, p.highlights, p.mrp, p.cost_price, p.selling_price, p.member_price, p.stock_qty, p.batch_no, p.expiry_date, p.is_active, req.params.id]);
  if (old.image_url !== newImage) removeLocalUpload(old.image_url);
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
// shared filter builder for the orders list and the summary counts
function orderFilter(query, { skip = [] } = {}) {
  const { status, date, slot, q: search } = query;
  const where = ['1=1']; const params = [];
  if (!skip.includes('status') && status && status !== 'All') { where.push('order_status=?'); params.push(status); }
  if (date) { where.push('delivery_date=?'); params.push(date); }
  if (!skip.includes('slot') && slot && slot !== 'All') { where.push('delivery_slot=?'); params.push(slot); }
  const term = clean(search, 60).replace(/[%_\\]/g, (m) => '\\' + m);
  if (term) { where.push('(order_number LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?)'); params.push(`%${term}%`, `%${term}%`, `%${term}%`); }
  return { where, params };
}

// counts for the status tabs and slot pills of the Orders page
r.get('/orders/summary', wrap(async (req, res) => {
  const st = orderFilter(req.query, { skip: ['status'] });
  const rows = await q(`SELECT order_status s, COUNT(*) c FROM orders WHERE ${st.where.join(' AND ')} GROUP BY order_status`, st.params);
  const status = { All: 0, Pending: 0, Packed: 0, 'Out for Delivery': 0, Delivered: 0, Cancelled: 0, RTO: 0 };
  rows.forEach((x) => { status[x.s] = Number(x.c); status.All += Number(x.c); });
  const sl = orderFilter(req.query, { skip: ['slot'] });
  const slots = (await q(`SELECT delivery_slot label, COUNT(*) c FROM orders WHERE ${sl.where.join(' AND ')} GROUP BY delivery_slot`, sl.params)).map((x) => ({ label: x.label, count: Number(x.c) }));
  res.json({ status, slots });
}));

r.get('/orders', wrap(async (req, res) => {
  const { sort } = req.query;
  const { where, params } = orderFilter(req.query);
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

// Bulk dispatch steps: Pending -> Packed -> Out for Delivery for many orders at once (Delivered needs cost + payment, so it stays one by one)
r.patch('/orders/bulk', wrap(async (req, res) => {
  const ids = [...new Set((Array.isArray(req.body.ids) ? req.body.ids : []).map(Number).filter(Boolean))].slice(0, 100);
  const status = req.body.order_status;
  const from = { Packed: ['Pending'], 'Out for Delivery': ['Pending', 'Packed'] }[status];
  if (!from) throw new HttpError(400, 'Bulk update supports Packed and Out for Delivery only');
  if (!ids.length) throw new HttpError(400, 'Select at least one order');
  const out = await q(`UPDATE orders SET order_status=? WHERE id IN (?) AND order_status IN (?)`, [status, ids, from]);
  res.json({ ok: true, updated: out.affectedRows, skipped: ids.length - out.affectedRows });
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
      // only what was still going to the customer goes back to stock (rejected items were already returned)
      const items = await Q('SELECT * FROM order_items WHERE order_id=?', [o.id]);
      for (const it of items) { const e = effQty(it); if (it.product_id && e > 0) await Q('UPDATE products SET stock_qty = stock_qty + ? WHERE id=?', [e, it.product_id]); }
      await cancelOrderMembership(Q, o.id);   // Pending (or activated) membership linked to this order is cancelled
    }
    await Q('UPDATE orders SET order_status=? WHERE id=?', [status, o.id]);
    if (status === 'Delivered') await Q(`UPDATE order_items SET item_status='Delivered' WHERE order_id=? AND item_status='Pending'`, [o.id]);
    if (hasCost && ['Out for Delivery', 'Delivered', 'RTO'].includes(status)) await Q('UPDATE orders SET delivery_expense=? WHERE id=?', [cost, o.id]);
    if (!goingBad) await recalcOrder(Q, o.id);   // refreshes net profit (delivery cost etc.)
    else if (hasCost) await Q('UPDATE orders SET delivery_expense=? WHERE id=?', [cost, o.id]);
    const activated = await activateMembershipIfReady(Q, o.id);   // Delivered + Paid => Pending -> Active
    return { ok: true, order_status: status, membership_activated: activated };
  });
  res.json(out);
}));

// Item-level control: accept / reject items, change quantity, update price & landing cost, manual adjustment, delivery fee waiver
r.patch('/orders/:id/items', wrap(async (req, res) => {
  const b = req.body || {};
  const out = await tx(async (conn) => {
    const Q = async (sql, p = []) => (await conn.query(sql, p))[0];
    const [o] = await Q('SELECT * FROM orders WHERE id=? FOR UPDATE', [req.params.id]);
    if (!o) throw new HttpError(404, 'Order not found');
    if (['Cancelled', 'RTO'].includes(o.order_status)) throw new HttpError(400, `A ${o.order_status} order cannot be edited`);
    const rows = await Q('SELECT * FROM order_items WHERE order_id=? FOR UPDATE', [o.id]);
    const byId = new Map(rows.map((i) => [i.id, i]));
    for (const u of Array.isArray(b.items) ? b.items : []) {
      const it = byId.get(Number(u.id));
      if (!it) throw new HttpError(400, 'Unknown item in this order');
      const status = ['Pending', 'Delivered', 'Rejected'].includes(u.item_status) ? u.item_status : it.item_status;
      let dq = u.delivered_qty === undefined ? it.delivered_qty : Math.floor(Number(u.delivered_qty));
      if (!(dq >= 0 && dq <= it.qty)) throw new HttpError(400, `Quantity for "${it.product_name}" must be between 0 and ${it.qty}`);
      if (status === 'Rejected') dq = it.delivered_qty > 0 ? it.delivered_qty : it.qty;   // keep qty so it can be re-accepted
      const newStatus = status !== 'Rejected' && dq === 0 ? 'Rejected' : status;
      if (newStatus === 'Rejected' && status !== 'Rejected') dq = it.qty;
      const price = u.unit_sold_price === undefined ? it.unit_sold_price : Number(u.unit_sold_price);
      const cost = u.unit_cost_price === undefined ? it.unit_cost_price : Number(u.unit_cost_price);
      const mrp = u.unit_mrp === undefined ? it.unit_mrp : Number(u.unit_mrp);
      if (![price, cost, mrp].every((x) => Number.isFinite(x) && x >= 0)) throw new HttpError(400, 'Prices must be valid numbers');
      // stock follows the effective quantity
      const oldEff = effQty(it), newEff = newStatus === 'Rejected' ? 0 : dq, diff = newEff - oldEff;
      if (it.product_id && diff !== 0) {
        if (diff > 0) {
          const ok = await Q('UPDATE products SET stock_qty = stock_qty - ? WHERE id=? AND stock_qty >= ?', [diff, it.product_id, diff]);
          if (!ok.affectedRows) throw new HttpError(400, `Not enough stock to re-add "${it.product_name}"`);
        } else await Q('UPDATE products SET stock_qty = stock_qty + ? WHERE id=?', [-diff, it.product_id]);
      }
      await Q('UPDATE order_items SET item_status=?, delivered_qty=?, unit_sold_price=?, unit_cost_price=?, unit_mrp=? WHERE id=?', [newStatus, dq, price, cost, mrp, it.id]);
      if (b.apply_catalog && it.product_id) {   // distributor batch change: also update the catalogue landing cost + MRP
        const [p] = await Q('SELECT selling_price FROM products WHERE id=?', [it.product_id]);
        if (p && mrp < Number(p.selling_price)) throw new HttpError(400, `New MRP for "${it.product_name}" is below its selling price. Update prices in Inventory first.`);
        await Q('UPDATE products SET cost_price=?, mrp=? WHERE id=?', [cost, mrp, it.product_id]);
      }
    }
    const adj = b.adjustment_amount === undefined ? Number(o.adjustment_amount) : Number(b.adjustment_amount);
    if (!Number.isFinite(adj) || Math.abs(adj) > 100000) throw new HttpError(400, 'Enter a valid adjustment amount');
    const waived = b.waive_delivery_fee === undefined ? !!o.delivery_fee_waived : !!b.waive_delivery_fee;
    await Q('UPDATE orders SET adjustment_amount=?, delivery_fee_waived=? WHERE id=?', [money(adj), waived ? 1 : 0, o.id]);
    const totals = await recalcOrder(Q, o.id);
    const [fresh] = await Q('SELECT * FROM orders WHERE id=?', [o.id]);
    return { ok: true, ...totals, order: (await attachItems(Q, [fresh]))[0] };
  });
  res.json(out);
}));

// Payment mode / status / UTR. Delivered + Paid also activates a pending VIP membership.
r.patch('/orders/:id/payment', wrap(async (req, res) => {
  const b = req.body || {};
  const status = ['Pending', 'Paid', 'Partial', 'Refunded'].includes(b.payment_status) ? b.payment_status : null;
  const mode = ['Cash', 'UPI', 'Split'].includes(b.paid_mode) ? b.paid_mode : null;
  if (!status) throw new HttpError(400, 'Choose a payment status');
  const out = await tx(async (conn) => {
    const Q = async (sql, p = []) => (await conn.query(sql, p))[0];
    const [o] = await Q('SELECT * FROM orders WHERE id=? FOR UPDATE', [req.params.id]);
    if (!o) throw new HttpError(404, 'Order not found');
    const total = Number(o.total_payable);
    let cash = Number(b.cash_amount) || 0, upi = Number(b.upi_amount) || 0;
    if (cash < 0 || upi < 0) throw new HttpError(400, 'Amounts cannot be negative');
    if (status === 'Pending') { cash = 0; upi = 0; }
    else if (status === 'Refunded') { cash = Number(o.cash_amount); upi = Number(o.upi_amount); }   // keep the record of what was collected before refund
    else {
      if (!mode) throw new HttpError(400, 'Select how the customer paid: Cash, UPI or Split');
      if (mode === 'Cash' && b.cash_amount === undefined) cash = total;
      if (mode === 'UPI' && b.upi_amount === undefined) upi = total;
      if (mode === 'Cash') upi = 0; if (mode === 'UPI') cash = 0;
      if (status === 'Paid' && Math.abs(cash + upi - total) > 0.5) throw new HttpError(400, `Cash + UPI must equal the bill (₹${total}). Use "Partial" if the customer paid only some of it.`);
      if (status === 'Partial' && !(cash + upi > 0 && cash + upi < total)) throw new HttpError(400, 'For a partial payment the collected amount must be above 0 and below the bill total');
    }
    const utr = clean(b.utr, 40) || null;
    await Q('UPDATE orders SET payment_status=?, paid_mode=?, cash_amount=?, upi_amount=?, utr=?, paid_at=? WHERE id=?',
      [status, status === 'Pending' ? null : mode || o.paid_mode, money(cash), money(upi), utr, status === 'Pending' ? null : istNow().date + ' ' + istNow().time, o.id]);
    const activated = await activateMembershipIfReady(Q, o.id);
    return { ok: true, membership_activated: activated };
  });
  res.json(out);
}));

// Today's collection summary
r.get('/collections', wrap(async (req, res) => {
  const now = istNow(); const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : now.date;
  const [c] = await q(
    `SELECT COALESCE(SUM(cash_amount),0) cash, COALESCE(SUM(upi_amount),0) upi, COUNT(*) paid_orders FROM orders
     WHERE DATE(paid_at) = ? AND payment_status IN ('Paid','Partial') AND order_status NOT IN ('Cancelled','RTO')`, [date]);
  const [p] = await q(
    `SELECT COALESCE(SUM(total_payable - cash_amount - upi_amount),0) pending, COUNT(*) cnt, COALESCE(SUM(CASE WHEN payment_mode='COD' THEN total_payable - cash_amount - upi_amount ELSE 0 END),0) cod
     FROM orders WHERE payment_status IN ('Pending','Partial') AND order_status NOT IN ('Cancelled','RTO') AND delivery_date <= ?`, [now.date]);
  res.json({ date, cash: money(c.cash), upi: money(c.upi), total: money(Number(c.cash) + Number(c.upi)), paid_orders: Number(c.paid_orders), pending_cod: money(p.cod), pending_total: money(p.pending), pending_orders: Number(p.cnt) });
}));

// Picking list: combined item count for all pending orders of a slot (what to buy / pack)
r.get('/picking-list', wrap(async (req, res) => {
  const { date, slot } = req.query;
  const where = [`o.order_status IN ('Pending','Packed')`]; const params = [];
  if (date) { where.push('o.delivery_date=?'); params.push(date); }
  if (slot && slot !== 'All') { where.push('o.delivery_slot=?'); params.push(slot); }
  const rows = await q(
    `SELECT oi.product_id, oi.product_name, SUM(oi.delivered_qty) qty, COUNT(DISTINCT o.id) orders, MAX(p.stock_qty) stock, MAX(p.batch_no) batch
     FROM orders o JOIN order_items oi ON oi.order_id=o.id LEFT JOIN products p ON p.id=oi.product_id
     WHERE ${where.join(' AND ')} AND oi.item_status<>'Rejected' GROUP BY oi.product_id, oi.product_name ORDER BY oi.product_name`, params);
  const [{ n }] = await q(`SELECT COUNT(*) n FROM orders o WHERE ${where.join(' AND ')}`, params);
  // stock was already reduced when orders were placed, so "stock" here is what is left on the shelf after reserving these orders
  res.json({ orders: Number(n), items: rows.map((x) => ({ ...x, qty: Number(x.qty), stock_left: x.stock == null ? null : Number(x.stock) })), units: rows.reduce((t, x) => t + Number(x.qty), 0) });
}));

/* ---------- Membership plans ---------- */
r.get('/plans', wrap(async (_req, res) => res.json(await listPlans({ all: true }))));
r.post('/plans', wrap(async (req, res) => {
  const b = req.body || {}; const name = clean(b.name, 40);
  const price = Number(b.price), days = Math.floor(Number(b.duration_days));
  if (!name) throw new HttpError(400, 'Plan name is required');
  if (!(price >= 0) || !(days >= 1 && days <= 3650)) throw new HttpError(400, 'Enter a valid price and duration (1 to 3650 days)');
  const badge = clean(b.badge, 30) || null; const act = b.is_active === false || b.is_active === 0 ? 0 : 1; const sort = Math.floor(Number(b.sort_order)) || 0;
  if (b.id) {
    const out = await q('UPDATE membership_plans SET name=?, price=?, duration_days=?, badge=?, is_active=?, sort_order=? WHERE id=?', [name, price, days, badge, act, sort, b.id]);
    if (!out.affectedRows) throw new HttpError(404, 'Plan not found');
  } else await q('INSERT INTO membership_plans (name,price,duration_days,badge,is_active,sort_order) VALUES (?,?,?,?,?,?)', [name, price, days, badge, act, sort]);
  res.json({ ok: true });   // placed orders keep the price/duration they were bought at
}));
r.delete('/plans/:id', wrap(async (req, res) => {
  const [used] = await q('SELECT COUNT(*) c FROM orders WHERE membership_plan_id=?', [req.params.id]);
  if (used.c > 0) { await q('UPDATE membership_plans SET is_active=0 WHERE id=?', [req.params.id]); return res.json({ ok: true, hidden: true, message: 'This plan has past orders, so it was hidden instead of deleted.' }); }
  await q('DELETE FROM membership_plans WHERE id=?', [req.params.id]); res.json({ ok: true });
}));

r.get('/storage', (_req, res) => res.json({ permanent: cloudinaryEnabled(), provider: cloudinaryEnabled() ? 'Cloudinary' : 'Local disk (temporary on free hosting)' }));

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
r.get('/slots', wrap(async (_req, res) => {
  const rows = await q(
    `SELECT s.*, (s.closed_date = CURDATE()) closed_today,
       (SELECT COUNT(*) FROM orders o WHERE o.delivery_slot=s.slot_label AND o.delivery_date=CURDATE() AND o.order_status NOT IN ('Cancelled','RTO')) booked_today,
       (SELECT COUNT(*) FROM orders o WHERE o.delivery_slot=s.slot_label AND o.delivery_date=DATE_ADD(CURDATE(), INTERVAL 1 DAY) AND o.order_status NOT IN ('Cancelled','RTO')) booked_tomorrow,
       (SELECT COUNT(*) FROM orders o WHERE o.delivery_slot=s.slot_label) total_orders
     FROM delivery_slots s ORDER BY s.cutoff_time, s.id`);
  res.json(rows.map((x) => ({ ...x, closed_today: !!x.closed_today, booked_today: Number(x.booked_today), booked_tomorrow: Number(x.booked_tomorrow), total_orders: Number(x.total_orders) })));
}));
r.post('/slots', wrap(async (req, res) => {
  const { id, slot_label, cutoff_time, max_orders, is_active } = req.body;
  const slotDate = /^\d{4}-\d{2}-\d{2}$/.test(req.body.slot_date || '') ? req.body.slot_date : null;   // empty = repeats every day
  if (slotDate && slotDate < istNow().date) throw new HttpError(400, 'The date of a one-day slot cannot be in the past');
  const label = clean(slot_label, 100);
  if (!label) throw new HttpError(400, 'Slot name is required');
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(cutoff_time || '')) throw new HttpError(400, 'Cutoff time is required (HH:MM)');
  const cut = cutoff_time.length === 5 ? `${cutoff_time}:00` : cutoff_time;
  const max = Math.floor(Number(max_orders));
  if (!(max >= 1 && max <= 500)) throw new HttpError(400, 'Max orders per day must be between 1 and 500');
  const act = is_active === false || is_active === 0 ? 0 : 1;
  const [dup] = await q('SELECT id FROM delivery_slots WHERE LOWER(slot_label)=LOWER(?) AND id<>?', [label, Number(id) || 0]);
  if (dup) throw new HttpError(400, 'A slot with this name and time already exists. For a one-day slot use a different name, for example "Special evening".');
  if (id) {
    const [old] = await q('SELECT slot_label FROM delivery_slots WHERE id=?', [id]);
    if (!old) throw new HttpError(404, 'Slot not found');
    await q('UPDATE delivery_slots SET slot_label=?,cutoff_time=?,max_orders=?,is_active=?,slot_date=? WHERE id=?', [label, cut, max, act, slotDate, id]);
    // orders store the slot label: keep upcoming orders attached to the renamed slot so capacity counts and picking lists stay correct
    if (old.slot_label !== label) await q('UPDATE orders SET delivery_slot=? WHERE delivery_slot=? AND delivery_date >= CURDATE()', [label, old.slot_label]);
  } else await q('INSERT INTO delivery_slots (slot_label,cutoff_time,max_orders,is_active,slot_date) VALUES (?,?,?,?,?)', [label, cut, max, act, slotDate]);
  res.json({ ok: true });
}));
// "Close for today": the slot disappears from checkout for today only and opens again tomorrow
r.patch('/slots/:id/close-today', wrap(async (req, res) => {
  const out = await q('UPDATE delivery_slots SET closed_date = ? WHERE id=?', [req.body.closed ? istNow().date : null, req.params.id]);
  if (!out.affectedRows) throw new HttpError(404, 'Slot not found');
  res.json({ ok: true });
}));
r.delete('/slots/:id', wrap(async (req, res) => {
  const [s] = await q('SELECT slot_label FROM delivery_slots WHERE id=?', [req.params.id]);
  if (!s) throw new HttpError(404, 'Slot not found');
  const [{ c }] = await q('SELECT COUNT(*) c FROM orders WHERE delivery_slot=?', [s.slot_label]);
  if (c > 0) { await q('UPDATE delivery_slots SET is_active=0 WHERE id=?', [req.params.id]); return res.json({ ok: true, hidden: true, message: 'This slot has past orders, so it was paused instead of deleted.' }); }
  await q('DELETE FROM delivery_slots WHERE id=?', [req.params.id]); res.json({ ok: true });
}));

/* ---------- Stock alerts ---------- */
r.get('/stock-alerts', wrap(async (_req, res) => res.json(await q(
  `SELECT a.id,a.customer_phone,a.is_notified,a.created_at,p.id product_id,p.name product_name,p.stock_qty
   FROM stock_alerts a JOIN products p ON p.id=a.product_id ORDER BY a.is_notified, a.created_at DESC`))));
r.patch('/stock-alerts/:id', wrap(async (req, res) => { await q('UPDATE stock_alerts SET is_notified=? WHERE id=?', [req.body.is_notified ? 1 : 0, req.params.id]); res.json({ ok: true }); }));

/* ---------- Members / CRM ---------- */
r.get('/members', wrap(async (_req, res) => {
  const now = istNow();
  const rows = await q(
    `SELECT u.id,u.name,u.phone,u.address,u.landmark,u.pincode,u.is_member,u.membership_plan,u.membership_expiry,u.created_at, (u.password_hash IS NOT NULL) has_password, (SELECT COUNT(*) FROM orders o WHERE o.customer_phone=u.phone AND o.order_status='Delivered') delivered_orders,
            (SELECT COALESCE(SUM(total_payable),0) FROM orders o WHERE o.customer_phone=u.phone AND o.order_status='Delivered') lifetime_value
     FROM users u ORDER BY u.is_member DESC, u.membership_expiry, u.created_at DESC`);
  res.json(rows.map((u) => ({
    ...u, has_password: !!u.has_password, active: !!u.is_member && !!u.membership_expiry && u.membership_expiry >= now.date,
    days_left: u.membership_expiry ? Math.round((new Date(u.membership_expiry) - new Date(now.date)) / 864e5) : null,
  })));
}));
r.post('/members', wrap(async (req, res) => {
  const { phone, name, plan_id, amount_paid } = req.body;
  if (!isPhone(phone)) throw new HttpError(400, 'Valid 10-digit phone required');
  const out = await tx(async (conn) => {
    const Q = async (sql, p = []) => (await conn.query(sql, p))[0];
    const [plan] = await Q('SELECT * FROM membership_plans WHERE id=?', [Number(plan_id)]);
    if (!plan) throw new HttpError(400, 'Choose a plan');
    const now = istNow();
    let [u] = await Q('SELECT * FROM users WHERE phone=? FOR UPDATE', [phone]);
    if (!u) {
      if (clean(name).length < 2) throw new HttpError(400, 'New customer: name is required');
      const id = (await Q('INSERT INTO users (name,phone) VALUES (?,?)', [clean(name, 120), phone])).insertId;
      [u] = await Q('SELECT * FROM users WHERE id=?', [id]);
    }
    const active = isActiveMember(u, now.date);
    const base = active ? u.membership_expiry : now.date;
    const end = addDays(base, plan.duration_days);
    await Q('INSERT INTO memberships (user_id,plan_name,amount_paid,duration_days,start_date,end_date,prev_expiry,status) VALUES (?,?,?,?,?,?,?,?)',
      [u.id, plan.name, amount_paid === '' || amount_paid == null ? plan.price : Number(amount_paid), plan.duration_days, active ? addDays(base, 1) : now.date, end, u.membership_expiry || null, 'Active']);
    await Q('UPDATE users SET is_member=1, membership_plan=?, membership_expiry=? WHERE id=?', [plan.name, end, u.id]);
    return { ok: true, expiry: end };
  });
  res.json(out);
}));
// Customer forgot the password: clear it so they can set a new one (they must prove ownership with an order number)
r.post('/members/:id/reset-password', wrap(async (req, res) => { await q('UPDATE users SET password_hash=NULL WHERE id=?', [req.params.id]); res.json({ ok: true }); }));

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
  const upi = clean(b.upi_id, 80);
  if (upi && !/^[\w.\-]{2,}@[\w.\-]{2,}$/.test(upi)) throw new HttpError(400, 'Enter a valid UPI ID, e.g. yourname@bank');
  const status = ['Open', 'Closed', 'NextSlot'].includes(b.store_status) ? b.store_status : (b.is_store_open === false ? 'Closed' : 'Open');
  const n = (v, d) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);
  await q(
    `UPDATE store_settings SET is_store_open=?, store_status=?, status_message=?, announcement_text=?, serviceable_pincodes=?, whatsapp_number=?, upi_id=?, upi_name=?,
       delivery_fee=?, free_delivery_min=?, member_free_delivery_min=?, min_order_value=?, delivery_cost_per_order=? WHERE id=1`,
    [status === 'Closed' ? 0 : 1, status, clean(b.status_message, 200) || null, clean(b.announcement_text, 300), JSON.stringify([...new Set(pins)]), wa, upi || null, clean(b.upi_name, 80) || 'Vertex Health',
     n(b.delivery_fee, 30), n(b.free_delivery_min, 399), n(b.member_free_delivery_min, 299), n(b.min_order_value, 149), n(b.delivery_cost_per_order, 25)]);
  res.json({ ok: true });
}));

export default r;
