// Owner safety tools: suspending a user takes everything of theirs offline at once; AI failures are logged for the admin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DB_MEMORY = '1';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'webber-safety-'));
process.env.STORAGE_DRIVER = 'local';
delete process.env.OPENROUTER_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
process.env.APP_URL = 'http://localhost:0';

const { app } = await import('../src/server.js');
const { q } = await import('../src/db.js');
const { fleetUsage } = await import('../src/usage.js');

let server;
let base;
before(async () => {
  await new Promise((r) => (server = app.listen(0, r)));
  base = `http://localhost:${server.address().port}`;
});
after(() => {
  server.close();
  try {
    fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  } catch {
    /* the database file is still open on Windows; the OS temp folder is cleaned later */
  }
});

class Visitor {
  cookie = '';
  constructor(ip = '203.0.113.1') { this.ip = ip; }
  async call(method, url, body) {
    const res = await fetch(base + url, {
      method,
      headers: { 'content-type': 'application/json', cookie: this.cookie, 'x-forwarded-for': this.ip },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    const set = res.headers.getSetCookie?.() || [];
    if (set.length) this.cookie = set.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text };
  }
}

const brief = { name: 'Rule Breaker Shop', type: 'Shop', location: 'Kingston', phone: '876 555 0101' };
async function owner(email, name) {
  const v = new Visitor();
  assert.equal((await v.call('POST', '/api/auth/signup', { email, password: 'a-good-password-1', name })).status, 200);
  const made = await v.call('POST', '/api/sites', { brief: { ...brief, name } });
  assert.equal(made.status, 200);
  for (let i = 0; i < 80; i++) {
    const { json } = await v.call('GET', `/api/jobs/${made.json.jobId}`);
    if (json.job.status !== 'running') break;
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.equal((await v.call('POST', `/api/sites/${made.json.site.id}/publish`)).status, 200);
  return { v, site: made.json.site };
}

test('suspending a user kills their sites and login at once, and can be undone', async () => {
  const bad = await owner('bad@example.com', 'Bad Shop');
  const good = await owner('good@example.com', 'Good Shop');
  const boss = new Visitor('203.0.113.9');
  await boss.call('POST', '/api/auth/signup', { email: 'boss@example.com', password: 'a-good-password-9' });
  await q.run('UPDATE users SET is_admin = 1 WHERE email = ?', 'boss@example.com');
  const ov = (await boss.call('GET', '/api/admin/overview')).json;
  const badId = ov.clients.find((c) => c.email === 'bad@example.com').id;

  assert.equal((await fetch(`${base}/s/${bad.site.slug}/`)).status, 200, 'live before');
  assert.equal((await good.v.call('POST', `/api/admin/users/${badId}/suspend`, { reason: 'x' })).status, 403, 'only admins');
  assert.equal((await boss.call('POST', `/api/admin/users/${badId}/suspend`, { reason: 'no' })).status, 400, 'a reason is required');
  const adminId = ov.clients.find((c) => c.email === 'boss@example.com').id;
  assert.equal((await boss.call('POST', `/api/admin/users/${adminId}/suspend`, { reason: 'trying myself' })).status, 400, 'admins cannot be suspended');

  assert.equal((await boss.call('POST', `/api/admin/users/${badId}/suspend`, { reason: 'Hosting copyrighted images without permission (Terms 5).' })).status, 200);
  assert.equal((await fetch(`${base}/s/${bad.site.slug}/`)).status, 503, 'site offline instantly');
  assert.equal((await bad.v.call('GET', '/api/sites')).status, 401, 'their session is gone');
  const login = await new Visitor('203.0.113.50').call('POST', '/api/auth/login', { email: 'bad@example.com', password: 'a-good-password-1' });
  assert.equal(login.status, 403);
  assert.match(login.json.error, /suspended.*copyrighted/i, 'the user sees the reason');
  assert.equal((await new Visitor('203.0.113.51').call('POST', '/api/auth/login', { email: 'bad@example.com', password: 'wrong-password' })).status, 401, 'the reason is not shown to someone without the password');
  assert.equal((await fetch(`${base}/s/${good.site.slug}/`)).status, 200, 'other tenants are untouched');
  const after = (await boss.call('GET', '/api/admin/overview')).json;
  assert.equal(after.clients.find((c) => c.id === badId).state.reason, 'suspended');
  assert.equal(after.totals.suspended, 1);

  assert.equal((await boss.call('POST', `/api/admin/users/${badId}/unsuspend`)).status, 200);
  assert.equal((await fetch(`${base}/s/${bad.site.slug}/`)).status, 200, 'site is back');
  assert.equal((await new Visitor('203.0.113.52').call('POST', '/api/auth/login', { email: 'bad@example.com', password: 'a-good-password-1' })).status, 200, 'can log in again');
  const log = await q.all('SELECT action FROM admin_actions WHERE user_id = ? ORDER BY id', badId);
  assert.deepEqual(log.map((r) => r.action), ['suspend', 'unsuspend'], 'every action is recorded');
});

test('AI failures are logged and shown to the admin', async () => {
  const { buildWithTeam } = await import('../src/agents.js');
  const { logAiFailure } = await import('../src/jobs.js');
  const seen = [];
  await buildWithTeam({ name: 'Flaky Cafe', type: 'Cafe', phone: '876 555 0102' }, {
    deps: { writer: async () => { throw new Error('The AI took too long to respond.'); } },
    onFailure: (e) => seen.push(e),
  });
  assert.ok(seen.length >= 1 && /too long/.test(seen[0]), 'the team reports writer failures');
  await logAiFailure({ kind: 'generate', error: seen[0] });
  const boss = new Visitor('203.0.113.9');
  await boss.call('POST', '/api/auth/login', { email: 'boss@example.com', password: 'a-good-password-9' });
  const ov = (await boss.call('GET', '/api/admin/overview')).json;
  assert.ok(ov.aiFailures.length >= 1 && /too long/.test(ov.aiFailures[0].error));
  assert.ok(ov.totals.aiFailures24h >= 1);
});
