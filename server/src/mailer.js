import { HttpError } from './lib.js';

// Email goes out through Brevo's HTTPS API (free plan: 300 emails/day). Plain SMTP is blocked on Render's free plan, HTTPS is not.
export const mailConfigured = () => !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM_EMAIL);

export async function sendMail({ to, subject, html, text }) {
  if (!mailConfigured()) throw new HttpError(503, 'Email is not set up on this store yet.');
  const url = process.env.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: process.env.MAIL_FROM_NAME || 'Vertex Health', email: process.env.MAIL_FROM_EMAIL }, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    console.error('Email provider error', res.status, (await res.text().catch(() => '')).slice(0, 200));
    throw new HttpError(502, 'We could not send the email right now. Please try again in a few minutes.');
  }
}
