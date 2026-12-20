import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { HttpError } from './lib.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const uploadDir = path.join(__dirname, '..', 'uploads');

const cloud = () => ({ name: process.env.CLOUDINARY_CLOUD_NAME, key: process.env.CLOUDINARY_API_KEY, secret: process.env.CLOUDINARY_API_SECRET });
export const cloudinaryEnabled = () => { const c = cloud(); return !!(c.name && c.key && c.secret); };

// Cloudinary signature: sha1 of the sorted "k=v&k=v" string + API secret
export const cloudinarySignature = (params, secret) =>
  crypto.createHash('sha1').update(Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&') + secret).digest('hex');

const fileFilter = (_req, file, cb) => (/^image\/(jpeg|png|webp)$/.test(file.mimetype) ? cb(null, true) : cb(new HttpError(400, 'Only JPG, PNG or WEBP images are allowed')));

// With Cloudinary configured files stay in memory and go to the cloud (permanent). Otherwise they are written to ./uploads (temporary on free hosts).
export const upload = multer(cloudinaryEnabled()
  ? { storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter }
  : {
      storage: multer.diskStorage({ destination: uploadDir, filename: (_r, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${path.extname(file.originalname).toLowerCase()}`) }),
      limits: { fileSize: 3 * 1024 * 1024 }, fileFilter,
    });

/** Returns the public image URL for an uploaded file (Cloudinary https URL or /uploads/...). */
export async function storeUploadedImage(file) {
  if (!file) return null;
  if (!cloudinaryEnabled()) return `/uploads/${file.filename}`;
  const c = cloud();
  const params = { folder: 'vertex-health', timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  form.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
  Object.entries(params).forEach(([k, v]) => form.append(k, String(v)));
  form.append('api_key', c.key); form.append('signature', cloudinarySignature(params, c.secret));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${c.name}/image/upload`, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) throw new HttpError(502, `Image upload failed${data?.error?.message ? ': ' + data.error.message : ''}`);
  return data.secure_url;
}

export const removeLocalUpload = (url) => {
  if (url && url.startsWith('/uploads/')) fs.unlink(path.join(uploadDir, path.basename(url)), () => {});
};
