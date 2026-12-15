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
    o.membership_plan ? `VIP ${o.membership_plan} Pass: ${inr(o.membership_fee)}` : null,
    o.discount_amount > 0 ? `Discount: -${inr(o.discount_amount)}` : null,
    `Delivery: ${o.delivery_fee ? inr(o.delivery_fee) : 'FREE'}`,
    `*Total (${o.payment_mode}): ${inr(o.total_payable)}*`, '',
    `Name: ${o.customer_name}`, `Phone: ${o.customer_phone}`,
    `Address: ${o.delivery_address}${o.landmark ? ', ' + o.landmark : ''} - ${o.pincode}`,
    `Delivery: ${fmtDate(o.delivery_date)}, ${o.delivery_slot}`,
  ].filter((x) => x !== null).join('\n');
}

// Uploaded images live on the API server; on Vercel the API is on another domain (VITE_API_BASE)
export const imgSrc = (p) => {
  const u = p?.image_url;
  if (!u) return '/img/wellness.svg';
  return u.startsWith('/uploads') ? (import.meta.env.VITE_API_BASE || '') + u : u;
};

// "HH:MM:SS" cutoff vs current server time
export const slotOpenToday = (slot, serverTime) => serverTime < slot.cutoff_time;
export const hhmm = (t) => {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};
