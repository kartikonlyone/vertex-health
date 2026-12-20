import { HttpError, addDays, istNow, isActiveMember, money } from './lib.js';

// quantity that is really going to the customer (rejected items count as 0)
export const effQty = (it) => (it.item_status === 'Rejected' ? 0 : Number(it.delivered_qty));

/** Recalculate bill, landing cost and net profit from the order's items. Call inside a transaction (Q = query fn). */
export async function recalcOrder(Q, orderId) {
  const [o] = await Q('SELECT * FROM orders WHERE id=? FOR UPDATE', [orderId]);
  if (!o) throw new HttpError(404, 'Order not found');
  const items = await Q('SELECT * FROM order_items WHERE order_id=?', [orderId]);
  let mrp = 0, sell = 0, cost = 0;
  for (const it of items) { const e = effQty(it); mrp += e * it.unit_mrp; sell += e * it.unit_sold_price; cost += e * it.unit_cost_price; }
  mrp = money(mrp); sell = money(sell); cost = money(cost);
  let discount = Number(o.discount_amount);
  if (o.coupon_code && o.coupon_type) discount = o.coupon_type === 'PERCENT' ? (sell * Number(o.coupon_value)) / 100 : Number(o.coupon_value);
  discount = money(Math.min(discount, sell));
  const fee = o.delivery_fee_waived ? 0 : Number(o.delivery_fee);
  const adj = Number(o.adjustment_amount);
  const total = money(sell - discount + fee + Number(o.membership_fee) + adj);
  if (total < 0) throw new HttpError(400, 'The adjustment makes the bill negative. Reduce the adjustment.');
  const profit = money(sell - discount - cost + fee - Number(o.delivery_expense) + adj);
  const collected = Number(o.cash_amount) + Number(o.upi_amount);
  let payStatus = o.payment_status;
  if (payStatus === 'Paid' && collected < total - 0.5) payStatus = 'Partial'; // bill went up after payment was recorded
  await Q('UPDATE orders SET subtotal_mrp=?, subtotal_selling=?, discount_amount=?, total_cost=?, total_payable=?, net_profit=?, payment_status=? WHERE id=?',
    [mrp, sell, discount, cost, total, profit, payStatus, orderId]);
  return { total, profit, items_total: sell, cost, discount };
}

/** Membership goes Pending -> Active only when the order is Delivered AND Paid. */
export async function activateMembershipIfReady(Q, orderId) {
  const [o] = await Q('SELECT id,order_status,payment_status FROM orders WHERE id=?', [orderId]);
  if (!o || o.order_status !== 'Delivered' || o.payment_status !== 'Paid') return null;
  const [ms] = await Q(`SELECT * FROM memberships WHERE order_id=? AND status='Pending' FOR UPDATE`, [orderId]);
  if (!ms) return null;
  const [u] = await Q('SELECT * FROM users WHERE id=? FOR UPDATE', [ms.user_id]);
  const today = istNow().date;
  const active = isActiveMember(u, today);
  const days = Number(ms.duration_days) || 30;
  const start = active ? addDays(u.membership_expiry, 1) : today;
  const end = addDays(active ? u.membership_expiry : today, days);
  await Q(`UPDATE memberships SET status='Active', start_date=?, end_date=?, prev_expiry=? WHERE id=?`, [start, end, u.membership_expiry || null, ms.id]);
  await Q('UPDATE users SET is_member=1, membership_plan=?, membership_expiry=? WHERE id=?', [ms.plan_name, end, ms.user_id]);
  return { plan: ms.plan_name, expiry: end };
}

/** Cancelled / RTO order: linked membership is cancelled (and an already-activated one is rolled back). */
export async function cancelOrderMembership(Q, orderId) {
  const rows = await Q(`SELECT * FROM memberships WHERE order_id=? AND status IN ('Pending','Active') FOR UPDATE`, [orderId]);
  for (const ms of rows) {
    await Q(`UPDATE memberships SET status='Cancelled' WHERE id=?`, [ms.id]);
    if (ms.status === 'Active') {
      const ok = ms.prev_expiry && ms.prev_expiry >= istNow().date;
      await Q('UPDATE users SET is_member=?, membership_plan=?, membership_expiry=? WHERE id=?', [ok ? 1 : 0, ok ? 'Restored' : null, ms.prev_expiry || null, ms.user_id]);
    }
  }
}

/** Fields a customer may see (no cost / profit). */
export const PUBLIC_ORDER_COLS = `id,order_number,customer_name,customer_phone,delivery_address,landmark,pincode,delivery_date,delivery_slot,
  subtotal_mrp,subtotal_selling,discount_amount,coupon_code,delivery_fee,delivery_fee_waived,adjustment_amount,membership_plan,membership_days,membership_fee,
  member_pricing,original_total,total_payable,payment_mode,payment_status,paid_mode,cash_amount,upi_amount,order_status,bill_token,created_at`;

export async function attachItems(Q, orders) {
  if (!orders.length) return orders;
  const its = await Q('SELECT order_id,product_id,product_name,qty,unit_mrp,unit_sold_price,item_status,delivered_qty FROM order_items WHERE order_id IN (?)', [orders.map((o) => o.id)]);
  orders.forEach((o) => { o.items = its.filter((i) => i.order_id === o.id); });
  return orders;
}
