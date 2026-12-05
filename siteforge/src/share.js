// Share links for previews: a signed, expiring URL so a phone (scanning the QR code) can open a draft without logging in.
// Stateless: the token is an expiry plus an HMAC of the site id and expiry, so it cannot be forged or reused on another site.
import crypto from 'node:crypto';

const secret = process.env.APP_SECRET || (process.env.DATABASE_URL ? crypto.createHash('sha256').update(`webber-share|${process.env.DATABASE_URL}`).digest('hex') : crypto.randomBytes(32).toString('hex'));
const sign = (id, exp) => crypto.createHmac('sha256', secret).update(`${id}.${exp}`).digest('hex').slice(0, 24);

export const SHARE_TTL_MS = 24 * 3600 * 1000;

export function shareToken(siteId, ttlMs = SHARE_TTL_MS) {
  const exp = Date.now() + ttlMs;
  return `${exp.toString(36)}.${sign(siteId, exp)}`;
}

export function verifyShare(siteId, token) {
  const [e, sig] = String(token || '').split('.');
  const exp = parseInt(e, 36);
  if (!exp || !sig || exp < Date.now()) return false;
  const want = Buffer.from(sign(siteId, exp));
  const got = Buffer.from(sig);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

/** Is this address one a phone cannot reach? (localhost and private networks) */
export const isLocalUrl = (u) => {
  try {
    const h = new URL(u).hostname;
    return /^(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.endsWith('.localhost');
  } catch {
    return true;
  }
};
