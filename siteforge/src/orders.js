// Taking a customer's order from a published website (a plain HTML form post) and showing the thank-you page.
import crypto from 'node:crypto';
import express from 'express';
import { q, now, newId } from './db.js';
import { limitsFor, tooManyAttempts } from './auth.js';
import { offlinePage } from './serve.js';
import { orderingOn, readOrder, newRef, thankYouPage, errorPage } from './shop.js';

export const formBody = express.urlencoded({ extended: false, limit: '20kb', parameterLimit: 80 });

const brandOf = (site) => (String(site.draft_html || '').match(/--brand:(#[0-9a-f]{6})/i) || [])[1] || '#2563eb';

export async function takeOrder(site, req, res, homeHref) {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  if (!site) return res.status(404).type('html').send('Not found');
  const owner = await q.get('SELECT * FROM users WHERE id = ?', site.user_id);
  const lim = owner && await limitsFor(owner);
  if (!owner || owner.suspended_at || site.status !== 'published' || site.admin_locked || !lim.state.active)
    return res.status(503).type('html').send(offlinePage(site.name));
  let brief = {};
  try { brief = JSON.parse(site.brief || '{}'); } catch {}
  const brand = brandOf(site);
  const o = brief.ordering;
  if (!orderingOn(brief)) return res.status(409).type('html').send(errorPage(site.name, brand, 'Online ordering is closed right now. Please message us to order.', homeHref));
  if (tooManyAttempts(`order:${site.id}:${req.ip}`))
    return res.status(429).type('html').send(errorPage(site.name, brand, 'We received several orders from this connection in a short time. Please message us to add more.', homeHref));

  const r = readOrder(o, req.body);
  if (r.spam) return res.type('html').send(errorPage(site.name, brand, 'Your order could not be sent. Please message us to order.', homeHref));
  if (r.error) return res.status(400).type('html').send(errorPage(site.name, brand, r.error, homeHref));
  const order = r.order;

  // The same order sent twice (a double tap, a refresh) is stored once.
  const fingerprint = crypto.createHash('sha1').update(`${site.id}|${order.phone.replace(/\D/g, '')}|${JSON.stringify(order.lines.map((l) => [l.id, l.qty]))}`).digest('hex');
  const dupe = await q.get('SELECT ref FROM orders WHERE site_id = ? AND fingerprint = ? AND created_at > ?', site.id, fingerprint, now() - 30 * 60e3);
  let ref = dupe?.ref;
  if (!ref) {
    for (let i = 0; i < 6 && !ref; i++) {
      const c = newRef(site.name);
      if (!await q.get('SELECT 1 FROM orders WHERE site_id = ? AND ref = ?', site.id, c)) ref = c;
    }
    ref ||= `${newRef(site.name)}${newId(2).toUpperCase()}`;
    const t = now();
    await q.run(
      `INSERT INTO orders (id, site_id, ref, status, name, phone, email, fulfilment, address, wanted, notes, items, total_cents, currency, fingerprint, created_at, updated_at)
       VALUES (?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(10), site.id, ref, order.name, order.phone, order.email || null, order.fulfilment, order.address || null, order.wanted || null, order.notes || null,
      JSON.stringify(order.lines), Math.round(order.total * 100), o.currency, fingerprint, t, t,
    );
  }
  res.type('html').send(thankYouPage({ siteName: site.name, brand, o, order, ref, whatsapp: brief.whatsapp || brief.phone, homeHref }));
}
