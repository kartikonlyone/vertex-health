const BASE = import.meta.env.VITE_API_BASE || '';

export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data; }
}

async function request(path, { method = 'GET', body, token, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch(`${BASE}/api${path}`, { method, headers, body: payload }); }
  catch { throw new ApiError('No internet connection. Please check and try again.', 0); }
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new ApiError(data?.error || 'Something went wrong. Please try again.', res.status, data);
  return data;
}

export const api = {
  config: () => request('/store-config'),
  products: (params = {}) => request(`/products?${new URLSearchParams(params)}`),
  product: (id) => request(`/products/${id}`),
  notify: (product_id, phone) => request('/stock-alerts', { method: 'POST', body: { product_id, phone } }),
  review: (b, token) => request('/reviews', { method: 'POST', body: b, token }),
  verifyMember: (phone) => request('/members/verify', { method: 'POST', body: { phone } }),
  coupon: (code, subtotal) => request('/coupons/validate', { method: 'POST', body: { code, subtotal } }),
  placeOrder: (b) => request('/orders', { method: 'POST', body: b }),
  customerOrders: (phone, token) => request(`/orders/customer/${phone}`, { token }),
  customerLogin: (phone, password) => request('/customer/login', { method: 'POST', body: { phone, password } }),
  customerRegister: (b) => request('/customer/register', { method: 'POST', body: b }),
  customerForgot: (phone) => request('/customer/forgot', { method: 'POST', body: { phone } }),
  customerReset: (b) => request('/customer/reset-password', { method: 'POST', body: b }),
  customerRecoverWithOrder: (b) => request('/customer/recover-with-order', { method: 'POST', body: b }),
  customerChangePassword: (b, token) => request('/customer/change-password', { method: 'POST', body: b, token }),
  customerSetEmail: (b, token) => request('/customer/email', { method: 'POST', body: b, token }),
  bill: (orderNumber, token) => request(`/bill/${encodeURIComponent(orderNumber)}/${encodeURIComponent(token)}`),
  // admin
  admin: (token) => ({
    login: (username, password) => request('/admin/login', { method: 'POST', body: { username, password } }),
    get: (p) => request(`/admin${p}`, { token }),
    post: (p, body) => request(`/admin${p}`, { method: 'POST', body, token }),
    put: (p, body) => request(`/admin${p}`, { method: 'PUT', body, token }),
    patch: (p, body) => request(`/admin${p}`, { method: 'PATCH', body, token }),
    del: (p) => request(`/admin${p}`, { method: 'DELETE', token }),
    postForm: (p, form) => request(`/admin${p}`, { method: 'POST', form, token }),
    putForm: (p, form) => request(`/admin${p}`, { method: 'PUT', form, token }),
  }),
};
