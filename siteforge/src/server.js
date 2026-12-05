// Entry point. One Node process serves:
//   yourdomain.com            -> marketing page, client dashboard (/app), admin (/admin), API
//   <name>.yourdomain.com     -> each client's published website (read from the bucket)
//   client-own-domain.com     -> a client's site on their own domain (set in admin)
import './asyncExpress.js';
import express from 'express';
import path from 'node:path';
import { config, ROOT, RESERVED_SLUGS, siteUrl } from './config.js';
import { formBody, takeOrder } from './orders.js';
import { q, dbKind } from './db.js';
import { loadUser, sameOriginOnly, tooManyAttempts } from './auth.js';
import { intakePage, intakeDonePage, applyAnswers } from './intake.js';
import { setOrderSection } from './design.js';
import { api, saveDraft } from './sites.js';
import { admin } from './admin.js';
import { billing } from './billing.js';
import { serveSite, placeholder, renderPage } from './serve.js';
import { storage } from './storage/index.js';
import { providerName, dailyBudget } from './models.js';
import { verifyShare } from './share.js';
import { EXAMPLES } from './examples.js';
import { templateSite } from './templates.js';

if (config.adminEmails.length) {
  for (const email of config.adminEmails) await q.run('UPDATE users SET is_admin = 1 WHERE email = ?', email);
}

export const app = express();
export default app; // Vercel runs the exported Express app
app.disable('x-powered-by');
app.set('trust proxy', true);

// "persistent" says whether data survives a restart: a real database and bucket storage, not memory or local disk.
app.get('/healthz', (_req, res) => res.json({ ok: true, db: dbKind, storage: config.storage.driver, persistent: dbKind === 'supabase-postgres' && config.storage.driver === 's3' && process.env.DB_MEMORY !== '1' }));
app.get('/favicon.ico', (req, res, next) => {
  const host = (req.hostname || '').toLowerCase();
  if (host === config.rootDomain || !host.endsWith(`.${config.rootDomain}`)) return res.redirect(301, '/static/icon.svg');
  next(); // client sites can have their own favicon
});
app.get('/_ph/:size/:label', placeholder);

// ---- client websites, routed by host name ----
app.use(async (req, res, next) => {
  const host = (req.hostname || '').toLowerCase();
  const root = config.rootDomain;
  try {
    if (!host || host === root) return next();
    if (host === `www.${root}`) return res.redirect(301, config.appUrl + req.originalUrl);
    let site;
    if (host.endsWith(`.${root}`)) {
      const sub = host.slice(0, -(root.length + 1));
      if (sub.includes('.') || RESERVED_SLUGS.has(sub)) return next();
      site = await q.get('SELECT * FROM sites WHERE slug = ?', sub);
    } else {
      site = await q.get('SELECT * FROM sites WHERE custom_domain = ?', host.replace(/^www\./, ''));
      if (!site) return next();
    }
    if (req.method === 'POST' && req.path === '/order') return formBody(req, res, () => takeOrder(site, req, res, '/').catch(next));
    return await serveSite(site, req.path, res);
  } catch (e) {
    next(e);
  }
});

// ---- main app ----
app.use(loadUser);
app.use('/api', sameOriginOnly, express.json({ limit: '2mb' }));
app.use(billing);
app.use('/api/admin', admin);
app.use('/api', api);

// Orders from a client's website: by path, and from an exported copy hosted elsewhere.
app.post('/s/:slug/order', formBody, async (req, res, next) => {
  try {
    const site = await q.get('SELECT * FROM sites WHERE slug = ?', String(req.params.slug).toLowerCase());
    await takeOrder(site, req, res, `/s/${encodeURIComponent(req.params.slug)}/`);
  } catch (e) { next(e); }
});
app.post('/o/:id', formBody, async (req, res, next) => {
  try {
    const site = await q.get('SELECT * FROM sites WHERE id = ?', req.params.id);
    const back = String(req.get('referer') || '').match(/^https?:\/\/[^\s"<>]+$/)?.[0] || (site ? siteUrl(site.slug) : '/');
    await takeOrder(site, req, res, back);
  } catch (e) { next(e); }
});

// The owner's assistant: a private, signed link where the site owner answers questions and the answers fill in the site.
async function intakeFor(req) {
  const site = await q.get('SELECT * FROM sites WHERE id = ?', req.params.id);
  if (!site || !verifyShare(`intake:${site.id}`, req.params.token)) return null;
  const owner = await q.get('SELECT suspended_at FROM users WHERE id = ?', site.user_id);
  if (owner?.suspended_at) return null;
  const row = await q.get('SELECT * FROM intakes WHERE site_id = ?', site.id);
  return row ? { site, row, questions: JSON.parse(row.questions || '[]'), answers: JSON.parse(row.answers || '{}') } : null;
}
const brandOf = (site) => (site.draft_html || '').match(/--brand:\s*(#[0-9a-f]{6})/i)?.[1] || '';
const intakeHeaders = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
const gone = '<!DOCTYPE html><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;padding:2rem"><h1>This link has expired</h1><p>Ask your web designer for a new one.</p>';
app.get('/q/:id/:token', async (req, res, next) => {
  try {
    const it = await intakeFor(req);
    res.set(intakeHeaders);
    if (!it) return res.status(404).type('html').send(gone);
    res.type('html').send(intakePage({ siteName: it.site.name, brand: brandOf(it.site), intro: it.row.intro, questions: it.questions, answers: it.answers, action: req.path }));
  } catch (e) { next(e); }
});
app.post('/q/:id/:token', formBody, async (req, res, next) => {
  try {
    const it = await intakeFor(req);
    res.set(intakeHeaders);
    if (!it) return res.status(404).type('html').send(gone);
    // Each answer saves as it is given, so allow more posts than the order form does.
    if (tooManyAttempts(`intake:${it.site.id}:${req.ip}`, 120)) return res.status(429).type('html').send('<p style="font-family:sans-serif;padding:2rem">Too many tries. Please wait a few minutes.</p>');
    // A skipped question keeps its earlier answer; a new answer replaces it.
    const answers = { ...it.answers };
    for (const q2 of it.questions) {
      const v = String(req.body?.[`a_${q2.id}`] ?? '').trim().slice(0, 1500);
      if (v) answers[q2.id] = v;
    }
    const count = it.questions.filter((q2) => answers[q2.id]).length;
    const { brief, changed } = applyAnswers(JSON.parse(it.site.brief || '{}'), it.questions, answers);
    const t = Date.now();
    await q.run('UPDATE intakes SET answers = ?, answered_at = ?, updated_at = ? WHERE site_id = ?', JSON.stringify(answers), t, t, it.site.id);
    await q.run('UPDATE sites SET brief = ?, updated_at = ? WHERE id = ?', JSON.stringify(brief), t, it.site.id);
    if (it.site.draft_html && brief.ordering) {
      const html = setOrderSection(it.site.draft_html, brief);
      if (html !== it.site.draft_html) await saveDraft(it.site.id, html, 'Owner answered the assistant', 'design');
    }
    res.type('html').send(intakeDonePage({ siteName: it.site.name, brand: brandOf(it.site), changed, count, action: req.path }));
  } catch (e) { next(e); }
});

// Same sites by path, e.g. yourdomain.com/s/bobs-barber/ (handy before wildcard DNS is set up)
app.get(['/s/:slug', '/s/:slug/*'], async (req, res, next) => {
  try {
    const rest = req.params[0];
    if (rest === undefined && !req.path.endsWith('/')) return res.redirect(301, `/s/${req.params.slug}/`);
    const site = await q.get('SELECT * FROM sites WHERE slug = ?', String(req.params.slug).toLowerCase());
    await serveSite(site, `/${rest || ''}`, res);
  } catch (e) {
    next(e);
  }
});

// Draft preview for the site owner (scripts disabled for safety; editing happens from the dashboard)
async function ownedSite(req) {
  if (!req.user) return null;
  return await q.get('SELECT * FROM sites WHERE id = ? AND (user_id = ? OR ? = 1)', req.params.id, req.user.id, req.user.is_admin ? 1 : 0);
}
app.get('/preview/:id', async (req, res) => {
  if (!req.path.endsWith('/')) return res.redirect(`/preview/${req.params.id}/`);
  const site = await ownedSite(req);
  if (!site) return res.status(404).send('Not found');
  res.set('Content-Security-Policy', 'sandbox allow-same-origin');
  res.set('Cache-Control', 'no-store');
  res.type('html').send(site.draft_html || '<!DOCTYPE html><html><body><p style="font-family:sans-serif;padding:2rem">Building…</p></body></html>');
});
app.get('/preview/:id/assets/:file', async (req, res, next) => {
  try {
    const site = await ownedSite(req);
    if (!site || !/^[a-z0-9._-]+$/i.test(req.params.file)) return res.status(404).end();
    const body = await storage.get(`sites/${site.id}/assets/${req.params.file}`);
    if (!body) return res.status(404).end();
    res.set('Content-Security-Policy', 'sandbox');
    res.set('X-Content-Type-Options', 'nosniff');
    res.type(path.extname(req.params.file)).send(body);
  } catch (e) {
    next(e);
  }
});

// Shared preview: a signed, expiring link (the QR code) so a phone can open a draft without logging in. Read-only, never indexed.
async function sharedSite(req) {
  const site = await q.get('SELECT * FROM sites WHERE id = ?', req.params.id);
  if (!site || !verifyShare(site.id, req.params.token)) return null;
  const owner = await q.get('SELECT suspended_at FROM users WHERE id = ?', site.user_id);
  return owner?.suspended_at ? null : site;
}
app.get('/p/:id/:token', async (req, res) => {
  if (!req.path.endsWith('/')) return res.redirect(`/p/${req.params.id}/${req.params.token}/`);
  const site = await sharedSite(req);
  if (!site) return res.status(404).type('html').send('<!DOCTYPE html><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;padding:2rem"><h1>This preview link has expired</h1><p>Ask the site owner for a fresh QR code.</p>');
  res.set({ 'Content-Security-Policy': 'sandbox allow-same-origin', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  res.type('html').send(site.draft_html || '<!DOCTYPE html><body><p>Still building…</p>');
});
app.get('/p/:id/:token/assets/:file', async (req, res, next) => {
  try {
    const site = await sharedSite(req);
    if (!site || !/^[a-z0-9._-]+$/i.test(req.params.file)) return res.status(404).end();
    const body = await storage.get(`sites/${site.id}/assets/${req.params.file}`);
    if (!body) return res.status(404).end();
    res.set({ 'Content-Security-Policy': 'sandbox', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=300' });
    res.type(path.extname(req.params.file)).send(body);
  } catch (e) {
    next(e);
  }
});

// Example sites: the same component library, filled with a clearly fictional business.
app.get('/examples/:key', (req, res) => {
  const ex = EXAMPLES[req.params.key];
  if (!ex) return res.status(404).send('Not found');
  res.set({ 'Content-Security-Policy': 'sandbox allow-same-origin', 'Cache-Control': 'public, max-age=300' });
  res.type('html').send(templateSite(ex.brief));
});
app.get('/api/examples', (_req, res) => res.json({ examples: Object.entries(EXAMPLES).map(([key, e]) => ({ key, label: e.label, blurb: e.blurb, type: e.brief.type, vibe: e.brief.vibe || '' })) }));

// Pages
app.use('/static', express.static(path.join(ROOT, 'public', 'static'), { maxAge: '1h' }));
app.get('/', (_req, res) => res.type('html').send(renderPage('index.html')));
app.get(['/app', '/app/*'], (_req, res) => res.type('html').send(renderPage('app.html')));
app.get('/admin', (req, res) => {
  if (!req.user?.is_admin) return res.redirect('/app');
  res.type('html').send(renderPage('admin.html'));
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((err, req, res, _next) => {
  console.error(err);
  if (req.path.startsWith('/api')) return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  res.status(500).send('Something went wrong.');
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'src', 'server.js')) {
  app.listen(config.port, async () => {
    const port = config.appPort ? `:${config.appPort}` : '';
    console.log(`\n  ${config.brand} is running`);
    console.log(`  Home page:   ${config.appUrl}`);
    console.log(`  Dashboard:   ${config.appUrl}/app`);
    console.log(`  Client site: ${config.appProtocol}//<name>.${config.rootDomain}${port}`);
    console.log(`  Storage:     ${config.storage.driver}${config.storage.driver === 's3' ? ` (${config.storage.bucket})` : ''}`);
    const ai = providerName() === 'openrouter' ? `OpenRouter free models (${(await dailyBudget()).left}/${(await dailyBudget()).limit} requests left today)` : providerName() === 'anthropic' ? config.ai.model : 'template mode (set OPENROUTER_API_KEY to use AI)';
    console.log(`  AI:          ${ai}
`);
  });
}
