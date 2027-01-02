export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
export const inr2 = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const pctOff = (mrp, price) => (mrp > 0 ? Math.round(((mrp - price) / mrp) * 100) : 0);
export const CATEGORIES = ['Skincare', 'Baby Care', 'Medical Devices', 'Ortho & Hygiene', 'Wellness'];

export const fmtDate = (d) => {
  if (!d) return '-';
  const dt = new Date(String(d).slice(0, 10) + 'T00:00:00');
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
export const daysUntil = (d, today) => Math.round((new Date(d + 'T00:00:00') - new Date(today + 'T00:00:00')) / 864e5);

export const waLink = (number, text) => `https://wa.me/${String(number).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
export const customerWa = (phone, text) => waLink('91' + phone, text);

export function orderWhatsAppText(o) {
  const lines = o.items.map((i, n) => `${n + 1}. ${i.product_name} x${i.qty} = ${inr(i.unit_sold_price * i.qty)}`);
  return [
    `*New Order ${o.order_number}* - Vertex Health`,
    '', ...lines, '',
    o.membership_plan ? `${o.membership_plan} (VIP pass): ${inr(o.membership_fee)}` : null,
    o.discount_amount > 0 ? `Discount: -${inr(o.discount_amount)}` : null,
    `Delivery: ${o.delivery_fee ? inr(o.delivery_fee) : 'FREE'}`,
    `*Total (${o.payment_mode}): ${inr(o.total_payable)}*`, '',
    `Name: ${o.customer_name}`, `Phone: ${o.customer_phone}`,
    `Address: ${o.delivery_address}${o.landmark ? ', ' + o.landmark : ''} - ${o.pincode}`,
    `Delivery: ${fmtDate(o.delivery_date)}, ${o.delivery_slot}`,
    o.bill_token ? `Bill: ${window.location.origin}/bill/${o.order_number}/${o.bill_token}` : null,
  ].filter((x) => x !== null).join('\n');
}

// Turns common "share" links into direct image links and upgrades http -> https (browsers block http images on https sites)
export function normalizeImageUrl(raw) {
  let u = String(raw || '').trim();
  if (!u || u.startsWith('/')) return u;
  u = u.replace(/^http:\/\/(?!localhost)/i, 'https://');
  let m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/) || u.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([\w-]+)/);
  if (m) return `https://lh3.googleusercontent.com/d/${m[1]}`;
  m = u.match(/^https:\/\/(?:www\.|m\.)?imgur\.com\/(?!a\/|gallery\/)(\w+)\/?$/i);
  if (m) return `https://i.imgur.com/${m[1]}.jpg`;
  if (/^https:\/\/www\.dropbox\.com\//i.test(u)) return u.replace('www.dropbox.com', 'dl.dropboxusercontent.com').replace(/[?&]dl=0/, '');
  return u;
}

// Uploaded images live on the API server; on Vercel the API is on another domain (VITE_API_BASE)
export const imgSrc = (p) => {
  const u = normalizeImageUrl(p?.image_url);
  if (!u) return '/img/wellness.svg';
  if (u.startsWith('/uploads')) return (import.meta.env.VITE_API_BASE || '') + u;
  // Cloudinary: ask for an auto-compressed, resized copy
  if (u.includes('res.cloudinary.com') && u.includes('/image/upload/') && !/\/upload\/[a-z]_/.test(u)) return u.replace('/image/upload/', '/image/upload/f_auto,q_auto,w_700/');
  return u;
};

// "HH:MM:SS" cutoff vs current server time
export const slotOpenToday = (slot, serverTime) => serverTime < slot.cutoff_time;
export const hhmm = (t) => {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

// ---------- orders / payments ----------
export const effQty = (it) => (it.item_status === 'Rejected' ? 0 : Number(it.delivered_qty ?? it.qty));
export const collected = (o) => Number(o.cash_amount || 0) + Number(o.upi_amount || 0);
// money still to be collected from the customer (drives the UPI QR amount)
export const amountDue = (o) => {
  if (!o || ['Cancelled', 'RTO'].includes(o.order_status) || ['Paid', 'Refunded'].includes(o.payment_status)) return 0;
  return Math.max(0, Math.round((Number(o.total_payable) - collected(o)) * 100) / 100);
};
export const upiLink = ({ upi, name, amount, order }) =>
  `upi://pay?pa=${upi}&pn=${encodeURIComponent(name || 'Vertex Health')}&am=${Number(amount).toFixed(2)}&cu=INR&tn=${encodeURIComponent('Order ' + order)}`;
export const billLink = (o) => `${window.location.origin}/bill/${o.order_number}/${o.bill_token}`;
export const planDuration = (days) => (days % 365 === 0 ? `${days / 365} year${days / 365 > 1 ? 's' : ''}` : days % 30 === 0 ? `${days / 30} month${days / 30 > 1 ? 's' : ''}` : `${days} days`);
export const newKey = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => ((Math.random() * 16) | 0).toString(16)));

// ---------- Meta Pixel tracking ----------
// Meta Pixel. eventID (e.g. the order number) lets Meta ignore a duplicate of the same event.
export const trackEvent = (eventName, params = {}, eventID) => {
  try {
    if (import.meta.env.DEV) console.log('[Pixel]', eventName, params, typeof window.fbq);
    if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
      if (eventID) window.fbq('track', eventName, params, { eventID });
      else window.fbq('track', eventName, params);
    }
  } catch { /* tracking must never break the store */ }
};