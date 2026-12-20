import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimitLib from 'express-rate-limit';
// DISABLE_RATE_LIMIT=true is for automated tests only
const rateLimit = (o) => (process.env.DISABLE_RATE_LIMIT === 'true' ? (_q, _s, next) => next() : rateLimitLib(o));
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import { pool, ensureSchema } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PROD = process.env.NODE_ENV === 'production';

if (PROD && (!process.env.JWT_SECRET || process.env.JWT_SECRET.startsWith('change-this') || process.env.ADMIN_PASSWORD === 'ChangeMe@123')) {
  console.error('Refusing to start in production with default JWT_SECRET / ADMIN_PASSWORD. Edit server/.env');
  process.exit(1);
}

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
// CORS lock: only the exact origins listed in CORS_ORIGIN may call the API from a browser (no wildcard).
const allowedOrigins = (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
if (PROD && !allowedOrigins.length) console.warn('CORS_ORIGIN is not set: browsers on other domains (e.g. your Vercel site) will be blocked. Set it to your site URL.');
app.use(cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true);                                           // same-origin / server-to-server / curl
    if (allowedOrigins.includes(origin.replace(/\/$/, ''))) return cb(null, true);
    if (!PROD && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return cb(null, true); // local development only
    return cb(null, false);
  },
}));
app.use(express.json({ limit: '200kb' }));

// Brute-force / abuse protection
app.use('/api/admin/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: { error: 'Too many login attempts. Try again in 15 minutes.' } }));
app.use(['/api/members/verify', '/api/orders/customer', '/api/reviews', '/api/stock-alerts'], rateLimit({ windowMs: 60 * 1000, max: 30, message: { error: 'Too many requests. Please slow down.' } }));
app.use('/api/customer', rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: { error: 'Too many attempts. Please try again in a few minutes.' } }));
app.use('/api/bill', rateLimit({ windowMs: 60 * 1000, max: 60, message: { error: 'Too many requests. Please slow down.' } }));
app.use('/api/orders', rateLimit({ windowMs: 60 * 1000, max: 20, message: { error: 'Too many requests. Please slow down.' } }));

// Ping this from UptimeRobot every 5-10 min so a free Render instance (and TiDB) stays awake
app.get(['/health', '/api/health'], async (_req, res) => { try { await pool.query('SELECT 1'); res.json({ ok: true }); } catch { res.status(503).json({ ok: false }); } });
app.use('/api/admin', adminRoutes);
app.use('/api', publicRoutes);
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads'), { maxAge: '7d' }));

// Production: serve the built React app from the same server
const dist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api|uploads).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err.status) return res.status(err.status).json({ error: err.message, ...err.extra });
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'Image too large (max 3 MB)' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

await ensureSchema();
const port = Number(process.env.PORT || 5000);
app.listen(port, () => console.log(`Vertex Health API running on http://localhost:${port}`));
