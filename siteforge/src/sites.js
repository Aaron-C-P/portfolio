// Client-facing API: accounts, sites, AI build/edit, versions, photos, publish/unpublish.
import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import { q, now, newId } from './db.js';
import { config, PLANS, RESERVED_SLUGS, siteUrl } from './config.js';
import {
  createUser, startSession, endSession, verifyPassword, requireUser, limitsFor, publicUser, tooManyAttempts,
} from './auth.js';
import { storage, invalidate, UPLOAD_TYPES, contentTypeFor } from './storage/index.js';
import { generateSite, editSite, aiEnabled, listModels, extractBriefWithAi, translateTexts } from './ai.js';
import { templateDocx, templateText, extractBrief, zip } from './documents.js';
import { readDesign, applyDesign, DIRECTIONS, TONES, LANGUAGES, translatableTexts, applyTranslation, exportFiles, setOrderSection } from './design.js';
import { cleanOrdering, ORDER_STATUSES, validStatus } from './shop.js';
import { cleanQuestions, defaultQuestions, INTAKE_TTL_MS } from './intake.js';
import { VIBES } from './templates.js';
import { shareToken, SHARE_TTL_MS, isLocalUrl } from './share.js';
import { qrSvg } from './qr.js';
import { checkPage } from './qa.js';
import { providerName, dailyBudget, isAllowedModel } from './models.js';
import { templateSite } from './templates.js';
import { cleanBrief, missingInfo } from './brief.js';
import { startJob, getJob, addEvent, getEvents, logAiFailure } from './jobs.js';
import { buildWithTeam } from './agents.js';
import { siteUsage } from './usage.js';
import { checkoutAvailable } from './billing.js';

export const api = express.Router();
const MAX_VERSIONS = 40;

// ---------- helpers ----------
export function siteJson(s) {
  let brief = {};
  try { brief = JSON.parse(s.brief || '{}'); } catch {}
  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    status: s.status,
    url: siteUrl(s.slug),
    pathUrl: `/s/${s.slug}/`,
    customDomain: s.custom_domain || null,
    hasUnpublishedChanges: !!s.has_unpublished_changes,
    adminLocked: !!s.admin_locked,
    hasContent: !!s.draft_html,
    brief,
    createdAt: s.created_at,
    updatedAt: s.updated_at,
    publishedAt: s.published_at,
  };
}

const cleanEmail = (e) => String(e || '').trim().toLowerCase();
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

export function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/g, '');
}

export async function slugProblem(slug) {
  if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug)) return 'Use 3–40 letters, numbers or dashes.';
  if (RESERVED_SLUGS.has(slug)) return 'That name is reserved.';
  if (await q.get('SELECT 1 FROM sites WHERE slug = ?', slug)) return 'That name is taken.';
  return null;
}

async function freeSlug(base) {
  let slug = slugify(base) || 'my-site';
  if (slug.length < 3) slug = `${slug}-site`;
  if (!await slugProblem(slug)) return slug;
  for (let i = 2; i < 500; i++) {
    const s = `${slug.slice(0, 36)}-${i}`;
    if (!await slugProblem(s)) return s;
  }
  return `${slug.slice(0, 30)}-${newId(3)}`;
}

async function ownSite(req, res) {
  const s = await q.get('SELECT * FROM sites WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
  if (!s) res.status(404).json({ error: 'Site not found.' });
  return s;
}

export async function saveDraft(siteId, html, note, source) {
  const t = now();
  await q.run(
    `UPDATE sites SET draft_html = ?, updated_at = ?,
       has_unpublished_changes = CASE WHEN status = 'draft' THEN 0 ELSE 1 END
     WHERE id = ?`,
    html, t, siteId,
  );
  await q.run('INSERT INTO site_versions (site_id, html, note, source, created_at) VALUES (?, ?, ?, ?, ?)', siteId, html, note, source, t);
  await q.run(
    `DELETE FROM site_versions WHERE site_id = ? AND id NOT IN
       (SELECT id FROM site_versions WHERE site_id = ? ORDER BY id DESC LIMIT ?)`,
    siteId, siteId, MAX_VERSIONS,
  );
}

const pickModel = (v) => {
  const m = String(v || '').trim().slice(0, 120);
  return isAllowedModel(m) ? m : '';
};

async function recordUsage(userId, kind, usage) {
  if (!usage) return; // template builds cost nothing
  await q.run('INSERT INTO ai_usage (user_id, kind, input_tokens, output_tokens, created_at) VALUES (?, ?, ?, ?, ?)',
    userId, kind, usage.input_tokens, usage.output_tokens, now());
}

async function aiAllowed(user, res, { allowDailyFallback = false } = {}) {
  const lim = await limitsFor(user);
  if (!lim.state.active) {
    res.status(402).json({ error: 'Your plan has ended. Choose a plan to keep building.', code: 'inactive' });
    return false;
  }
  if (!allowDailyFallback && providerName() === 'openrouter' && (await dailyBudget()).left <= 0) {
    res.status(429).json({
      error: 'The free AI limit for today has been reached. It resets at 00:00 UTC. You can still edit text and photos yourself.',
      code: 'ai_daily',
    });
    return false;
  }
  if (aiEnabled() && lim.aiUsed >= lim.aiPerMonth) {
    res.status(402).json({
      error: `You've used all ${lim.aiPerMonth} AI edits for this month. You can still edit text and photos yourself, or upgrade for more.`,
      code: 'ai_limit',
    });
    return false;
  }
  return true;
}

// ---------- account ----------
api.post('/auth/signup', async (req, res) => {
  const email = cleanEmail(req.body?.email);
  const password = String(req.body?.password || '');
  const name = String(req.body?.name || '').trim().slice(0, 80);
  if (!validEmail(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
  if (tooManyAttempts(`signup|${req.ip}`))
    return res.status(429).json({ error: 'Too many sign-ups from this connection. Try again later.' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (await q.get('SELECT 1 FROM users WHERE email = ?', email))
    return res.status(409).json({ error: 'An account with that email already exists. Try logging in.' });
  const user = await createUser({ email, password, name });
  await startSession(res, user.id);
  res.json({ user: publicUser(user) });
});

api.post('/auth/login', async (req, res) => {
  const email = cleanEmail(req.body?.email);
  if (tooManyAttempts(`${req.ip}|${email}`))
    return res.status(429).json({ error: 'Too many attempts. Wait 15 minutes and try again.' });
  const user = await q.get('SELECT * FROM users WHERE email = ?', email);
  if (!user || !verifyPassword(String(req.body?.password || ''), user.password_hash))
    return res.status(401).json({ error: 'Wrong email or password.' });
  if (user.suspended_at && !user.is_admin)
    return res.status(403).json({ error: `Your account has been suspended.${user.suspended_reason ? ` Reason: ${user.suspended_reason}` : ''}`, code: 'suspended' });
  await startSession(res, user.id);
  res.json({ user: publicUser(user) });
});

api.post('/auth/logout', async (req, res) => {
  await endSession(req, res);
  res.json({ ok: true });
});

api.get('/me', async (req, res) => {
  const base = {
    brand: config.brand,
    trialDays: config.trialDays,
    siteDomain: config.rootDomain + (config.appPort ? `:${config.appPort}` : ''),
  };
  if (!req.user) return res.json({ ...base, user: null });
  const lim = await limitsFor(req.user);
  res.json({
    ...base,
    user: publicUser(req.user),
    account: lim.state,
    limits: { maxSites: lim.maxSites, aiPerMonth: lim.aiPerMonth, aiUsed: lim.aiUsed },
    plans: ['starter'].map((id) => ({ ...PLANS[id], checkout: checkoutAvailable(id) })),
    aiEnabled: aiEnabled(),
    aiProvider: providerName(),
    aiDaily: providerName() === 'openrouter' ? await dailyBudget() : null,
    contact: config.contact,
  });
});

// ---------- AI models (free OpenRouter models, with today's request budget) ----------
api.get('/ai/models', requireUser, async (_req, res) => {
  const models = await listModels();
  res.json({
    provider: providerName(),
    models,
    default: models[0]?.id || null,
    daily: providerName() === 'openrouter' ? await dailyBudget() : null,
  });
});

// ---------- business information document ----------
const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
api.get('/brief/template.docx', (_req, res) => {
  res.set({ 'Content-Type': DOCX_TYPE, 'Content-Disposition': 'attachment; filename="business-information-form.docx"', 'Cache-Control': 'public, max-age=3600' });
  res.send(templateDocx());
});
api.get('/brief/template.txt', (_req, res) => {
  res.set({ 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'attachment; filename="business-information-form.txt"', 'Cache-Control': 'public, max-age=3600' });
  res.send(templateText());
});

// Read an uploaded form (DOCX, PDF or text) and return the brief it describes plus follow-up questions for what is missing.
api.post('/brief/extract', requireUser, express.raw({ type: () => true, limit: '6mb' }), async (req, res) => {
  const name = decodeURIComponent(String(req.headers['x-filename'] || 'form.docx'));
  if (!Buffer.isBuffer(req.body) || req.body.length < 20) return res.status(400).json({ error: 'That file is empty.' });
  let r;
  try {
    r = extractBrief(name, req.body);
  } catch (e) {
    return res.status(400).json({ error: String(e.message || 'We could not read that file.').slice(0, 200) });
  }
  let source = 'form';
  // A document that is not our form (a business plan, a flyer): let the AI pull out the facts, if AI is switched on.
  if (!r.found.length || !r.brief.name) {
    if (aiEnabled() && r.text.length > 40) {
      try {
        const ai = await extractBriefWithAi(r.text, pickModel(req.query.model));
        if (ai.brief?.name || ai.brief?.description) {
          r.brief = cleanBrief({ ...ai.brief, ...Object.fromEntries(Object.entries(r.brief).filter(([, v]) => v && (!Array.isArray(v) || v.length))) });
          r.questions = missingInfo(r.brief);
          source = 'ai';
          if (ai.usage) await recordUsage(req.user.id, 'extract', ai.usage);
        }
      } catch (e) {
        await logAiFailure({ userId: req.user.id, kind: 'extract', error: e.message });
      }
    }
    if (source === 'form' && !r.brief.name)
      return res.status(422).json({ error: 'We could not find your business details in that file. Use the downloadable form, or fill the details in by hand.', code: 'unrecognised' });
  }
  res.json({ brief: r.brief, found: r.found, questions: r.questions, source });
});

// ---------- sites ----------
api.use('/sites', requireUser);

api.get('/sites', async (req, res) => {
  const rows = await q.all('SELECT * FROM sites WHERE user_id = ? ORDER BY created_at DESC', req.user.id);
  res.json({ sites: rows.map(siteJson) });
});

api.get('/slug-check', requireUser, async (req, res) => {
  const slug = slugify(req.query.slug);
  res.json({ slug, problem: await slugProblem(slug), url: siteUrl(slug || 'name') });
});

api.post('/sites', async (req, res) => {
  const lim = await limitsFor(req.user);
  if (!await aiAllowed(req.user, res, { allowDailyFallback: true })) return;
  const count = (await q.get('SELECT COUNT(*) AS n FROM sites WHERE user_id = ?', req.user.id)).n;
  if (count >= lim.maxSites)
    return res.status(402).json({ error: `Your plan allows ${lim.maxSites} website${lim.maxSites === 1 ? '' : 's'}. Upgrade to add more.`, code: 'site_limit' });
  const brief = cleanBrief(req.body?.brief);
  if (!brief.name) return res.status(400).json({ error: 'Tell us your business name.' });
  let slug = req.body?.slug ? slugify(req.body.slug) : await freeSlug(brief.name);
  const problem = await slugProblem(slug);
  if (problem) return res.status(400).json({ error: `Web address: ${problem}` });

  const id = newId(6);
  const t = now();
  await q.run(
    `INSERT INTO sites (id, user_id, slug, name, status, brief, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'draft', ?, ?, ?)`,
    id, req.user.id, slug, brief.name, JSON.stringify(brief), t, t,
  );
  // A starter page is there straight away, so the owner can watch their site take shape while the team works.
  await q.run('UPDATE sites SET draft_html = ? WHERE id = ?', templateSite(brief), id);
  if (req.body?.deferBuild) return res.json({ site: siteJson(await q.get('SELECT * FROM sites WHERE id = ?', id)), jobId: null }); // the wizard uploads photos first, then asks for the build
  const userId = req.user.id;
  const model = pickModel(req.body?.model);
  const jobId = await startJob({ userId, siteId: id, kind: 'generate' }, async (update, jid) => {
    try {
      const { html, usage } = await buildWithTeam(brief, { model, pace: aiEnabled() ? 0 : 700, progress: update, emit: (e) => addEvent(jid, e), onFailure: (error) => logAiFailure({ userId, siteId: id, jobId: jid, kind: 'generate', error }) });
      await recordUsage(userId, 'generate', usage);
      await saveDraft(id, html, 'AI built your site', 'ai');
      return { message: 'Your site is ready!' };
    } catch (e) {
      // Never leave a new customer with an empty site: fall back to the built-in design.
      console.warn('[generate] AI failed, using template:', e.message);
      await logAiFailure({ userId, siteId: id, jobId: jid, kind: 'generate', error: `Fell back to the starter design: ${e.message}` });
      await saveDraft(id, templateSite(brief), 'Built from the starter design (AI was busy)', 'template');
      return { message: 'Your site is ready! (The AI was busy, so we used our starter design. Use “Redesign with AI” in a minute.)' };
    }
  });
  res.json({ site: siteJson(await q.get('SELECT * FROM sites WHERE id = ?', id)), jobId });
});

api.get('/sites/:id', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const versions = await q.all(
    'SELECT id, note, source, created_at FROM site_versions WHERE site_id = ? ORDER BY id DESC LIMIT ?', s.id, MAX_VERSIONS,
  );
  res.json({ site: siteJson(s), versions });
});

api.patch('/sites/:id', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const name = req.body?.name != null ? String(req.body.name).trim().slice(0, 80) : s.name;
  let slug = s.slug;
  if (req.body?.slug != null && slugify(req.body.slug) !== s.slug) {
    slug = slugify(req.body.slug);
    const problem = await slugProblem(slug);
    if (problem) return res.status(400).json({ error: `Web address: ${problem}` });
  }
  let brief = s.brief;
  if (req.body?.brief) brief = JSON.stringify(cleanBrief({ ...JSON.parse(s.brief || '{}'), ...req.body.brief }));
  await q.run('UPDATE sites SET name = ?, slug = ?, brief = ?, updated_at = ? WHERE id = ?', name || s.name, slug, brief, now(), s.id);
  res.json({ site: siteJson(await q.get('SELECT * FROM sites WHERE id = ?', s.id)) });
});

api.put('/sites/:id/html', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const html = String(req.body?.html || '');
  if (!/<html[\s>]/i.test(html) || html.length > 800_000) return res.status(400).json({ error: 'That page could not be saved.' });
  await saveDraft(s.id, html, String(req.body?.note || 'Your edits').slice(0, 120), 'manual');
  res.json({ site: siteJson(await q.get('SELECT * FROM sites WHERE id = ?', s.id)) });
});

api.post('/sites/:id/ai-edit', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const instruction = String(req.body?.instruction || '').trim().slice(0, 2000);
  if (!instruction) return res.status(400).json({ error: 'Tell the AI what to change.' });
  if (!s.draft_html) return res.status(400).json({ error: 'This site has no page yet.' });
  if (!await aiAllowed(req.user, res)) return;
  const userId = req.user.id;
  const model = pickModel(req.body?.model);
  const jobId = await startJob({ userId, siteId: s.id, kind: 'edit' }, async (update) => {
    const fresh = await q.get('SELECT draft_html, brief FROM sites WHERE id = ?', s.id);
    const { html, usage, summary } = await editSite(fresh.draft_html, instruction, JSON.parse(fresh.brief || '{}'), update, { model });
    await recordUsage(userId, 'edit', usage);
    await saveDraft(s.id, html, `AI: ${summary}`.slice(0, 200), 'ai');
    return { message: summary };
  });
  res.json({ jobId });
});

api.post('/sites/:id/regenerate', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  if (!await aiAllowed(req.user, res)) return;
  const brief = cleanBrief({ ...JSON.parse(s.brief || '{}'), ...(req.body?.brief || {}) });
  await q.run('UPDATE sites SET brief = ?, name = ? WHERE id = ?', JSON.stringify(brief), brief.name || s.name, s.id);
  const userId = req.user.id;
  const model = pickModel(req.body?.model);
  const jobId = await startJob({ userId, siteId: s.id, kind: 'generate' }, async (update, jid) => {
    const { html, usage } = await buildWithTeam(brief, { model, pace: aiEnabled() ? 0 : 700, progress: update, emit: (e) => addEvent(jid, e), onFailure: (error) => logAiFailure({ userId, siteId: s.id, jobId: jid, kind: 'generate', error }) });
    await recordUsage(userId, 'generate', usage);
    await saveDraft(s.id, html, 'AI rebuilt your site', 'ai');
    return { message: 'Fresh design ready!' };
  });
  res.json({ jobId });
});

// A link and QR code so the owner can open this draft on a real phone. Signed and expiring; read-only.
api.get('/sites/:id/share', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const base = config.appUrl.replace(/\/$/, '');
  const url = `${base}/p/${s.id}/${shareToken(s.id)}/`;
  res.json({ url, qrSvg: qrSvg(url), expiresInHours: Math.round(SHARE_TTL_MS / 3600000), reachable: !isLocalUrl(url) });
});

// The same page checks the team runs while building (SEO, quality, responsive), on whatever the draft is now.
api.get('/sites/:id/checks', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  let brief = {};
  try { brief = JSON.parse(s.brief || '{}'); } catch {}
  res.json({ report: checkPage(s.draft_html || '', brief) });
});

// ---------- design (instant, no AI) ----------
const SECTION_LABELS = { order: 'Order form', trust: 'Highlights bar', services: 'Services', products: 'Products / menu', pricing: 'Prices', gallery: 'Photo gallery', about: 'About', testimonials: 'Reviews', faq: 'Questions', cta: 'Call to action', contact: 'Contact' };

api.get('/sites/:id/design', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const current = readDesign(s.draft_html || '');
  res.json({
    design: current.supported ? { ...current, sections: current.sections.map((x) => ({ ...x, label: SECTION_LABELS[x.id] || x.id })) } : current,
    directions: Object.entries(DIRECTIONS).map(([key, d]) => ({ key, ...d, head: VIBES[key].head, body: VIBES[key].body, fonts: VIBES[key].fonts })),
    tones: Object.entries(TONES).map(([key, t]) => ({ key, label: t.label, bg: t.vars.bg, ink: t.vars.ink })),
    languages: LANGUAGES,
  });
});

api.post('/sites/:id/design', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  if (!s.draft_html) return res.status(400).json({ error: 'Build your site first.' });
  const b = req.body || {};
  const choice = {
    direction: DIRECTIONS[b.direction] ? b.direction : undefined,
    color: /^#[0-9a-f]{6}$/i.test(String(b.color || '')) ? b.color : undefined,
    tone: TONES[b.tone] ? b.tone : undefined,
    order: Array.isArray(b.order) ? b.order.map(String).filter((x) => /^[a-z]{2,20}$/.test(x)).slice(0, 20) : undefined,
    hidden: Array.isArray(b.hidden) ? b.hidden.map(String).filter((x) => /^[a-z]{2,20}$/.test(x)).slice(0, 20) : undefined,
  };
  let html;
  try {
    html = applyDesign(s.draft_html, choice);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  if (html === s.draft_html) return res.json({ site: siteJson(s), unchanged: true });
  const what = [choice.direction && `${DIRECTIONS[choice.direction].label} style`, choice.color && 'colour', choice.tone && `${TONES[choice.tone].label.toLowerCase()} background`, (choice.order || choice.hidden) && 'layout'].filter(Boolean);
  await saveDraft(s.id, html, `Design: ${what.join(', ') || 'updated'}`, 'design');
  res.json({ site: siteJson(await q.get('SELECT * FROM sites WHERE id = ?', s.id)) });
});

api.post('/sites/:id/translate', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const language = LANGUAGES.find((l) => l.toLowerCase() === String(req.body?.language || '').toLowerCase());
  if (!language) return res.status(400).json({ error: 'Choose a language from the list.' });
  if (!s.draft_html) return res.status(400).json({ error: 'Build your site first.' });
  if (!await aiAllowed(req.user, res)) return;
  const userId = req.user.id;
  const model = pickModel(req.body?.model);
  const jobId = await startJob({ userId, siteId: s.id, kind: 'translate' }, async (update) => {
    const fresh = await q.get('SELECT draft_html FROM sites WHERE id = ?', s.id);
    const texts = translatableTexts(fresh.draft_html);
    if (!texts.length) return { message: 'There were no words to translate.' };
    const { map, usage } = await translateTexts(texts, language, { model, onProgress: update });
    await recordUsage(userId, 'edit', usage);
    await saveDraft(s.id, applyTranslation(fresh.draft_html, map, language), `Translated into ${language}`, 'ai');
    return { message: `Translated into ${language}. Read it through before you publish: the AI can get things wrong.` };
  });
  res.json({ jobId });
});

// The whole site as a ZIP of plain files (index.html + photos), to keep or to host anywhere.
api.get('/sites/:id/export.zip', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  if (!s.draft_html) return res.status(400).json({ error: 'Build your site first.' });
  const assets = {};
  for (const o of await storage.list(`sites/${s.id}/assets/`)) {
    const body = await storage.get(o.key);
    if (body) assets[o.key.replace(`sites/${s.id}/`, '')] = body;
  }
  const buf = zip(exportFiles(s.draft_html, assets, s.name, `${config.appUrl.replace(/\/$/, '')}/o/${s.id}`));
  res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${s.slug}-website.zip"`, 'Cache-Control': 'no-store' });
  res.send(buf);
});

// ---------- online ordering ----------
const parseBrief = (s) => { try { return JSON.parse(s.brief || '{}'); } catch { return {}; } };
const orderJson = (o) => ({
  id: o.id, ref: o.ref, status: o.status, name: o.name, phone: o.phone, email: o.email, fulfilment: o.fulfilment, address: o.address,
  wanted: o.wanted, notes: o.notes, ownerNote: o.owner_note, items: JSON.parse(o.items || '[]'), total: Number(o.total_cents) / 100, currency: o.currency,
  createdAt: Number(o.created_at), updatedAt: Number(o.updated_at),
});

// Settings for the order form. A first visit gets a starting menu from the products already in the brief.
api.get('/sites/:id/shop', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const b = parseBrief(s);
  const ordering = b.ordering || cleanOrdering({
    heading: 'Christmas orders are open',
    items: (b.products || []).map((p) => ({ name: p.name, price: p.price, desc: p.desc })),
  });
  res.json({ ordering, statuses: ORDER_STATUSES, orderPath: `${siteUrl(s.slug)}/order`, whatsapp: b.whatsapp || b.phone || '' });
});

api.put('/sites/:id/shop', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const ordering = cleanOrdering(req.body?.ordering);
  if (ordering.enabled && !ordering.items.some((i) => !i.soldOut)) return res.status(400).json({ error: 'Add at least one item that is not sold out before you open ordering.' });
  const brief = cleanBrief({ ...parseBrief(s), ordering });
  let html = s.draft_html;
  try {
    if (html) html = setOrderSection(html, brief);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  await q.run('UPDATE sites SET brief = ?, updated_at = ? WHERE id = ?', JSON.stringify(brief), now(), s.id);
  if (html && html !== s.draft_html) await saveDraft(s.id, html, ordering.enabled ? 'Order form updated' : 'Order form taken off the site', 'design');
  res.json({ site: siteJson(await q.get('SELECT * FROM sites WHERE id = ?', s.id)), ordering });
});

// The owner's assistant link: questions (written by the builder, or worked out from what is missing) and answers.
const intakeJson = (s, row) => {
  const questions = JSON.parse(row.questions || '[]');
  const answers = JSON.parse(row.answers || '{}');
  const url = `${config.appUrl}/q/${s.id}/${shareToken(`intake:${s.id}`, INTAKE_TTL_MS)}`;
  return { url, local: isLocalUrl(config.appUrl), intro: row.intro || '', answeredAt: row.answered_at || null, items: questions.map((q2) => ({ ...q2, answer: answers[q2.id] || '' })) };
};
api.get('/sites/:id/intake', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const row = await q.get('SELECT * FROM intakes WHERE site_id = ?', s.id);
  res.json({ intake: row ? intakeJson(s, row) : null, suggested: defaultQuestions(parseBrief(s)) });
});
api.post('/sites/:id/intake', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const questions = req.body?.questions ? cleanQuestions(req.body.questions) : defaultQuestions(parseBrief(s));
  if (!questions.length) return res.status(400).json({ error: 'There is nothing left to ask. Add your own questions to send a link.' });
  const intro = String(req.body?.intro || '').trim().slice(0, 600);
  const old = await q.get('SELECT answers FROM intakes WHERE site_id = ?', s.id);
  const t = now();
  if (old) await q.run('UPDATE intakes SET intro = ?, questions = ?, updated_at = ? WHERE site_id = ?', intro, JSON.stringify(questions), t, s.id);
  else await q.run('INSERT INTO intakes (site_id, intro, questions, answers, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', s.id, intro, JSON.stringify(questions), '{}', t, t);
  res.json({ intake: intakeJson(s, await q.get('SELECT * FROM intakes WHERE site_id = ?', s.id)) });
});

api.get('/sites/:id/orders', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const rows = (await q.all('SELECT * FROM orders WHERE site_id = ? ORDER BY created_at DESC LIMIT 500', s.id)).map(orderJson);
  const open = rows.filter((o) => o.status !== 'cancelled');
  const make = {}; // what to bake: items still to be handed over
  for (const o of open.filter((x) => x.status !== 'completed')) for (const l of o.items) make[l.name] = (make[l.name] || 0) + l.qty;
  res.json({
    orders: rows,
    summary: {
      counts: Object.fromEntries(ORDER_STATUSES.map(([k]) => [k, rows.filter((o) => o.status === k).length])),
      unpaid: open.filter((o) => ['new', 'awaiting_payment'].includes(o.status)).reduce((t, o) => t + o.total, 0),
      paid: open.filter((o) => ['paid', 'ready', 'completed'].includes(o.status)).reduce((t, o) => t + o.total, 0),
      toMake: Object.entries(make).map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty),
    },
    currency: parseBrief(s).ordering?.currency || 'J$',
    statuses: ORDER_STATUSES,
  });
});

api.patch('/sites/:id/orders/:orderId', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const o = await q.get('SELECT * FROM orders WHERE id = ? AND site_id = ?', req.params.orderId, s.id);
  if (!o) return res.status(404).json({ error: 'Order not found.' });
  const status = req.body?.status != null ? String(req.body.status) : o.status;
  if (!validStatus(status)) return res.status(400).json({ error: 'Unknown status.' });
  const note = req.body?.ownerNote != null ? String(req.body.ownerNote).slice(0, 500) : o.owner_note;
  await q.run('UPDATE orders SET status = ?, owner_note = ?, updated_at = ? WHERE id = ?', status, note, now(), o.id);
  res.json({ order: orderJson(await q.get('SELECT * FROM orders WHERE id = ?', o.id)) });
});

api.get('/sites/:id/orders.csv', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const rows = (await q.all('SELECT * FROM orders WHERE site_id = ? ORDER BY created_at', s.id)).map(orderJson);
  const cell = (v) => { const t = String(v ?? ''); return /^[=+\-@]/.test(t) ? `"'${t.replace(/"/g, '""')}"` : `"${t.replace(/"/g, '""')}"`; };
  const lines = [['Reference', 'Date', 'Status', 'Name', 'Phone', 'Email', 'Pickup/Delivery', 'Address', 'Wanted', 'Items', 'Total', 'Notes', 'My note']]
    .concat(rows.map((o) => [o.ref, new Date(o.createdAt).toISOString().slice(0, 16).replace('T', ' '), ORDER_STATUSES.find(([k]) => k === o.status)?.[1], o.name, o.phone, o.email, o.fulfilment, o.address, o.wanted,
      o.items.map((l) => `${l.qty} x ${l.name}`).join('; '), o.total, o.notes, o.ownerNote]));
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${s.slug}-orders.csv"`, 'Cache-Control': 'no-store' });
  res.send('﻿' + lines.map((r) => r.map(cell).join(',')).join('\r\n'));
});

api.post('/sites/:id/restore/:versionId', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const v = await q.get('SELECT * FROM site_versions WHERE id = ? AND site_id = ?', req.params.versionId, s.id);
  if (!v) return res.status(404).json({ error: 'Version not found.' });
  await saveDraft(s.id, v.html, `Restored: ${v.note || 'earlier version'}`.slice(0, 200), 'restore');
  res.json({ site: siteJson(await q.get('SELECT * FROM sites WHERE id = ?', s.id)) });
});

api.post('/sites/:id/publish', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  if (!s.draft_html) return res.status(400).json({ error: 'Build your site first.' });
  const lim = await limitsFor(req.user);
  if (!lim.state.active)
    return res.status(402).json({ error: 'Choose a plan to put your site online.', code: 'inactive' });
  if (s.admin_locked) return res.status(403).json({ error: 'This site has been paused by support. Please contact us.' });
  await storage.put(`sites/${s.id}/index.html`, Buffer.from(s.draft_html, 'utf8'));
  invalidate(`sites/${s.id}/`);
  await q.run(`UPDATE sites SET status = 'published', has_unpublished_changes = 0, published_at = ?, updated_at = ? WHERE id = ?`, now(), now(), s.id);
  res.json({ site: siteJson(await q.get('SELECT * FROM sites WHERE id = ?', s.id)) });
});

api.post('/sites/:id/unpublish', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  await q.run(`UPDATE sites SET status = 'offline', updated_at = ? WHERE id = ?`, now(), s.id);
  invalidate(`sites/${s.id}/`);
  res.json({ site: siteJson(await q.get('SELECT * FROM sites WHERE id = ?', s.id)) });
});

api.delete('/sites/:id', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  if (String(req.body?.confirm || '') !== s.slug)
    return res.status(400).json({ error: `Type "${s.slug}" to confirm.` });
  await storage.deletePrefix(`sites/${s.id}/`);
  invalidate(`sites/${s.id}/`);
  await q.run('DELETE FROM sites WHERE id = ?', s.id);
  res.json({ ok: true });
});

// ---------- photos ----------
const MAGIC = [
  [/^\.png$/, (b) => b[0] === 0x89 && b[1] === 0x50],
  [/^\.jpe?g$/, (b) => b[0] === 0xff && b[1] === 0xd8],
  [/^\.gif$/, (b) => b.slice(0, 3).toString() === 'GIF'],
  [/^\.webp$/, (b) => b.slice(8, 12).toString() === 'WEBP'],
  [/^\.ico$/, (b) => b[0] === 0 && b[1] === 0],
];

api.post('/sites/:id/assets', express.raw({ type: () => true, limit: '8mb' }), async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const original = decodeURIComponent(String(req.headers['x-filename'] || 'photo.jpg'));
  const ext = path.extname(original).toLowerCase();
  const body = req.body;
  if (!UPLOAD_TYPES.has(ext)) return res.status(400).json({ error: 'Please upload a JPG, PNG, WebP or GIF image.' });
  if (!Buffer.isBuffer(body) || body.length < 16) return res.status(400).json({ error: 'That file is empty.' });
  const check = MAGIC.find(([re]) => re.test(ext));
  if (check && !check[1](body)) return res.status(400).json({ error: 'That file does not look like an image.' });
  const base = slugify(path.basename(original, ext)).slice(0, 30) || 'photo';
  const file = `${base}-${crypto.randomBytes(3).toString('hex')}${ext === '.jpeg' ? '.jpg' : ext}`;
  await storage.put(`sites/${s.id}/assets/${file}`, body);
  res.json({ path: `assets/${file}`, size: body.length });
});

api.get('/sites/:id/assets', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  const items = await storage.list(`sites/${s.id}/assets/`);
  res.json({
    assets: items.map((o) => ({ path: o.key.replace(`sites/${s.id}/`, ''), size: o.size, type: contentTypeFor(o.key) })),
  });
});

// ---------- jobs ----------
api.get('/jobs/:id', requireUser, async (req, res) => {
  const job = await getJob(req.params.id, req.user.id);
  if (!job) return res.status(404).json({ error: 'Job not found.' });
  const events = await getEvents(req.params.id, req.user.id, Number(req.query.after) || 0) || [];
  res.json({ job, events });
});

// How much room this site takes: bucket files, saved versions in the database, and what is cached in server memory.
api.get('/sites/:id/usage', async (req, res) => {
  const s = await ownSite(req, res);
  if (!s) return;
  res.json({ usage: await siteUsage(s.id) });
});
