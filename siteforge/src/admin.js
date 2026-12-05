// Owner admin panel API: every client, their plan, their sites, and monthly revenue.
import express from 'express';
import crypto from 'node:crypto';
import { q, now } from './db.js';
import { PLANS, siteUrl, config } from './config.js';
import { checkoutAvailable } from './billing.js';
import { requireUser, requireAdmin, accountState, hashPassword } from './auth.js';
import { invalidate } from './storage/index.js';
import { fleetUsage } from './usage.js';

export const admin = express.Router();
admin.use(requireUser, requireAdmin);

admin.get('/overview', async (_req, res) => {
  const users = await q.all(`
    SELECT u.*,
      (SELECT COUNT(*) FROM sites s WHERE s.user_id = u.id) AS site_count,
      (SELECT COUNT(*) FROM sites s WHERE s.user_id = u.id AND s.status = 'published') AS live_count
    FROM users u ORDER BY u.created_at DESC`);
  const d = new Date();
  const monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const usage = await q.get(
    'SELECT COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(output_tokens),0) AS output FROM ai_usage WHERE created_at >= ?',
    monthStart,
  );
  const totals = { users: 0, paying: 0, trials: 0, inactive: 0, mrr: 0, liveSites: 0, suspended: 0, aiCalls: usage.calls, aiInputTokens: usage.input, aiOutputTokens: usage.output };
  const clients = users.map((u) => {
    const st = accountState(u);
    totals.users++;
    if (u.is_admin) {}
    else if (st.reason === 'suspended') totals.suspended++;
    else if (st.reason === 'subscription' || st.reason === 'manual') {
      totals.paying++;
      totals.mrr += PLANS[st.plan]?.price || 0;
    } else if (st.reason === 'trial') totals.trials++;
    else totals.inactive++;
    if (st.reason !== 'suspended') totals.liveSites += u.live_count;
    return {
      id: u.id, email: u.email, name: u.name, isAdmin: !!u.is_admin, plan: u.plan, state: st,
      subStatus: u.sub_status, paidUntil: u.paid_until, trialEndsAt: u.trial_ends_at,
      sites: u.site_count, live: st.reason === 'suspended' ? 0 : u.live_count, createdAt: u.created_at,
      suspendedAt: u.suspended_at || null, suspendedReason: u.suspended_reason || '',
    };
  });
  const siteRows = await q.all(`SELECT s.id, s.slug, s.name, s.status, s.admin_locked, s.custom_domain, s.updated_at, u.email
                       FROM sites s JOIN users u ON u.id = s.user_id ORDER BY s.updated_at DESC`);
  const sites = siteRows.map((s) => ({ ...s, url: siteUrl(s.slug) }));
  const aiFailures = await q.all(`SELECT f.id, f.kind, f.error, f.created_at, s.name AS site_name, u.email
    FROM ai_failures f LEFT JOIN sites s ON s.id = f.site_id LEFT JOIN users u ON u.id = f.user_id ORDER BY f.id DESC LIMIT 25`);
  const since = now() - 864e5;
  const failures24h = (await q.get('SELECT COUNT(*) AS n FROM ai_failures WHERE created_at > ?', since)).n;
  // Is real payment connected? Only reports whether each piece is configured, never the values.
  const payments = {
    provider: 'Lemon Squeezy',
    checkoutLinks: { starter: checkoutAvailable('starter') },
    webhookSecret: !!config.billing.lemonWebhookSecret,
    variantMapping: Object.keys(config.billing.variants).some((k) => k && k !== 'undefined' && k !== ''),
    webhookUrl: `${config.appUrl}/webhooks/lemonsqueezy`,
  };
  payments.live = payments.checkoutLinks.starter && payments.webhookSecret;
  res.json({ totals: { ...totals, aiFailures24h: Number(failures24h) }, clients, sites, aiFailures, payments, plans: PLANS });
});

// Per-tenant storage and server memory, biggest first.
admin.get('/usage', async (_req, res) => {
  res.json(await fleetUsage());
});

admin.post('/users/:id', async (req, res) => {
  const u = await q.get('SELECT * FROM users WHERE id = ?', req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  const b = req.body || {};
  if (b.plan && PLANS[b.plan]) await q.run('UPDATE users SET plan = ? WHERE id = ?', b.plan, u.id);
  if (b.paidUntil !== undefined) {
    const t = b.paidUntil ? Date.parse(`${b.paidUntil}T23:59:59Z`) : null;
    if (b.paidUntil && !t) return res.status(400).json({ error: 'Use a date like 2026-12-31.' });
    await q.run('UPDATE users SET paid_until = ? WHERE id = ?', t, u.id);
  }
  if (b.extendTrialDays) {
    const base = Math.max(now(), u.trial_ends_at || 0);
    await q.run('UPDATE users SET trial_ends_at = ? WHERE id = ?', base + Number(b.extendTrialDays) * 864e5, u.id);
  }
  res.json({ ok: true });
});

// Suspend: lock the user out now and take every website and file of theirs offline. Nothing is deleted; reversible.
admin.post('/users/:id/suspend', async (req, res) => {
  const u = await q.get('SELECT * FROM users WHERE id = ?', req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  if (u.is_admin) return res.status(400).json({ error: 'Admin accounts cannot be suspended.' });
  const reason = String(req.body?.reason || '').trim().slice(0, 500);
  if (reason.length < 5) return res.status(400).json({ error: 'Give a reason (at least a short sentence). The user will see it.' });
  await q.run('UPDATE users SET suspended_at = ?, suspended_reason = ? WHERE id = ?', now(), reason, u.id);
  await q.run('DELETE FROM sessions WHERE user_id = ?', u.id);
  await q.run(`UPDATE jobs SET status = 'error', error = 'Account suspended.', finished_at = ? WHERE user_id = ? AND status = 'running'`, now(), u.id);
  for (const s of await q.all('SELECT id FROM sites WHERE user_id = ?', u.id)) invalidate(`sites/${s.id}/`);
  await q.run('INSERT INTO admin_actions (admin_id, user_id, action, reason, created_at) VALUES (?, ?, ?, ?, ?)', req.user.id, u.id, 'suspend', reason, now());
  res.json({ ok: true });
});

admin.post('/users/:id/unsuspend', async (req, res) => {
  const u = await q.get('SELECT * FROM users WHERE id = ?', req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  await q.run('UPDATE users SET suspended_at = NULL, suspended_reason = NULL WHERE id = ?', u.id);
  for (const s of await q.all('SELECT id FROM sites WHERE user_id = ?', u.id)) invalidate(`sites/${s.id}/`);
  await q.run('INSERT INTO admin_actions (admin_id, user_id, action, reason, created_at) VALUES (?, ?, ?, ?, ?)', req.user.id, u.id, 'unsuspend', null, now());
  res.json({ ok: true });
});

admin.post('/users/:id/reset-password', async (req, res) => {
  const u = await q.get('SELECT * FROM users WHERE id = ?', req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  const temp = crypto.randomBytes(6).toString('base64url');
  await q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(temp), u.id);
  await q.run('DELETE FROM sessions WHERE user_id = ?', u.id);
  res.json({ tempPassword: temp });
});

admin.post('/sites/:id', async (req, res) => {
  const s = await q.get('SELECT * FROM sites WHERE id = ?', req.params.id);
  if (!s) return res.status(404).json({ error: 'Site not found.' });
  const b = req.body || {};
  if (b.locked !== undefined) await q.run('UPDATE sites SET admin_locked = ? WHERE id = ?', b.locked ? 1 : 0, s.id);
  if (b.customDomain !== undefined) {
    const dom = String(b.customDomain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '') || null;
    if (dom && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(dom)) return res.status(400).json({ error: 'That domain looks wrong.' });
    try {
      await q.run('UPDATE sites SET custom_domain = ? WHERE id = ?', dom, s.id);
    } catch {
      return res.status(409).json({ error: 'Another site already uses that domain.' });
    }
  }
  invalidate(`sites/${s.id}/`);
  res.json({ ok: true });
});
