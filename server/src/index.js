import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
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
app.use(cors({ origin: (process.env.CORS_ORIGIN || '').split(',').filter(Boolean).length ? process.env.CORS_ORIGIN.split(',') : true }));
app.use(express.json({ limit: '200kb' }));

// Brute-force / abuse protection
app.use('/api/admin/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: { error: 'Too many login attempts. Try again in 15 minutes.' } }));
app.use(['/api/members/verify', '/api/orders/customer', '/api/reviews', '/api/stock-alerts'], rateLimit({ windowMs: 60 * 1000, max: 30, message: { error: 'Too many requests. Please slow down.' } }));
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
