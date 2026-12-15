export const PLANS = {
  Monthly: { price: 99, days: 30 },
  Quarterly: { price: 399, days: 90 },
  Yearly: { price: 999, days: 365 },
};

export class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const pad = (n) => String(n).padStart(2, '0');

// Current date/time in India (server may run in UTC on a VPS)
export function istNow() {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
    iso: new Date().toISOString(),
  };
}
export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export const isPhone = (p) => /^[6-9]\d{9}$/.test(String(p || ''));
export const isPincode = (p) => /^[1-9]\d{5}$/.test(String(p || ''));
export const clean = (s, max = 255) => String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
export const money = (n) => Math.round(Number(n) * 100) / 100;

export function parseJSON(v, fallback) {
  if (v == null) return fallback;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return fallback; }
}

export function isActiveMember(user, today) {
  return !!(user && user.is_member && user.membership_expiry && user.membership_expiry >= today);
}

export function calcCoupon(coupon, subtotal, today) {
  if (!coupon || !coupon.is_active) throw new HttpError(400, 'Invalid or inactive coupon code');
  if (coupon.expiry_date && coupon.expiry_date < today) throw new HttpError(400, 'This coupon has expired');
  if (subtotal < Number(coupon.min_order_amount)) throw new HttpError(400, `Add items worth Rs ${coupon.min_order_amount} to use this coupon`);
  let d = coupon.discount_type === 'PERCENT' ? (subtotal * Number(coupon.discount_value)) / 100 : Number(coupon.discount_value);
  return money(Math.min(d, subtotal));
}

export function deliveryFee(settings, itemsTotal, isMember) {
  const threshold = isMember ? Number(settings.member_free_delivery_min) : Number(settings.free_delivery_min);
  return itemsTotal >= threshold ? 0 : Number(settings.delivery_fee);
}
