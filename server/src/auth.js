import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { HttpError } from './lib.js';

const secret = () => process.env.JWT_SECRET || 'dev-secret';
const safeEq = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

export function adminLogin(username, password) {
  const u = process.env.ADMIN_USERNAME || 'admin';
  const p = process.env.ADMIN_PASSWORD || 'ChangeMe@123';
  if (!safeEq(username, u) || !safeEq(password, p)) throw new HttpError(401, 'Invalid username or password');
  return jwt.sign({ role: 'admin', u }, secret(), { expiresIn: '12h' });
}

export function requireAdmin(req, _res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  try {
    const p = jwt.verify(token, secret());
    if (p.role !== 'admin') throw new Error('role');
    req.admin = p;
    next();
  } catch {
    next(new HttpError(401, 'Admin login required'));
  }
}

// ---------- Customer accounts (phone + password) ----------
export const signCustomer = (u) => jwt.sign({ role: 'customer', uid: u.id, phone: u.phone }, secret(), { expiresIn: '30d' });

export function requireCustomer(req, _res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  try {
    const p = jwt.verify(token, secret());
    if (p.role !== 'customer') throw new Error('role');
    req.customer = { uid: p.uid, phone: p.phone };
    next();
  } catch {
    next(new HttpError(401, 'Please sign in to continue'));
  }
}
