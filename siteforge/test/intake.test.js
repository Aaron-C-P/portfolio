// The owner's assistant: a signed link, questions written for the owner, and answers that fill in the site.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DB_MEMORY = '1';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'webber-intake-'));
process.env.STORAGE_DRIVER = 'local';
delete process.env.OPENROUTER_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
process.env.APP_URL = 'http://localhost:0';
process.env.ADMIN_EMAILS = 'boss@example.com';

const { app } = await import('../src/server.js');
const { applyAnswers, cleanQuestions, defaultQuestions, intakePage } = await import('../src/intake.js');
const { cleanOrdering } = await import('../src/shop.js');
const { iconName } = await import('../src/icons.js');
const { renderSite } = await import('../src/library.js');

let server;
let base;
before(async () => {
  await new Promise((r) => (server = app.listen(0, r)));
  base = `http://localhost:${server.address().port}`;
});
after(() => {
  server.close();
  try { fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }); } catch { /* Windows keeps the file open */ }
});

let cookie = '';
async function call(method, url, body, form = false) {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json', cookie, 'x-forwarded-for': '198.51.100.40' },
    body: body ? (form ? new URLSearchParams(body).toString() : JSON.stringify(body)) : undefined,
  });
  const set = res.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const textBody = await res.text();
  let json = null;
  try { json = JSON.parse(textBody); } catch {}
  return { status: res.status, json, text: textBody, headers: res.headers };
}

test('service cards and menu items get icons that match their words', () => {
  assert.equal(iconName('Cheesecake loaves'), 'slice');
  assert.equal(iconName('Cream and jelly cakes'), 'cake');
  assert.equal(iconName('Banana bread'), 'bread');
  assert.equal(iconName('Custom celebration desserts'), 'gift');
  assert.equal(iconName('Haircuts'), 'scissors');
  const html = renderSite({ name: 'Sample Desserts', type: 'Bakery', phone: '876 555 0100', description: 'Custom desserts made to order for every celebration, big or small.', services: [{ title: 'Cheesecake loaves' }], ordering: cleanOrdering({ enabled: true, items: [{ name: 'Banana bread', price: 1500 }] }) });
  assert.match(html, /<b><svg[^>]+aria-hidden="true"/);
  assert.match(html, /<span class="mic"><svg/);
});

test('answers fill in prices, delivery and the about text; unknown targets stay notes', () => {
  const brief = { name: 'Sample Desserts', products: [{ name: 'Banana bread' }], ordering: cleanOrdering({ enabled: true, fulfilment: 'pickup', items: [{ name: 'Banana bread' }, { name: 'Custom cake' }] }) };
  const qs = cleanQuestions([
    { id: 'p', kind: 'price', ask: 'Banana bread price?', target: 'price:Banana bread' },
    { id: 'f', kind: 'choice', ask: 'Delivery?', choices: ['Pickup only', 'Both'], target: 'ordering:fulfilment' },
    { id: 'a', kind: 'long', ask: 'Your story?', target: 'brief:about' },
    { id: 'n', kind: 'long', ask: 'Flavours?', target: 'note' },
    { id: 'x', kind: 'text', ask: 'Sneaky', target: 'brief:name' },
    { id: 'y', kind: 'text', ask: 'Bad', target: 'javascript:alert(1)' },
  ]);
  assert.equal(qs.find((q) => q.id === 'y').target, 'note');
  const { brief: out, changed } = applyAnswers(brief, qs, { p: 'J$1,800', f: 'Both', a: 'Baking since 2018.', n: 'Vanilla, rum', x: 'Hacked' });
  assert.equal(out.ordering.items[0].price, 1800);
  assert.equal(out.products[0].price, 'J$1,800');
  assert.equal(out.ordering.fulfilment, 'both');
  assert.equal(out.about, 'Baking since 2018.');
  assert.equal(out.name, 'Sample Desserts', 'only allowed brief fields change');
  assert.deepEqual(changed, ['Price of Banana bread', 'Pickup and delivery', 'about']);
  // Suggested questions skip what is already known and never ask a price for a custom item.
  const suggested = defaultQuestions(out);
  assert.ok(!suggested.some((q) => /Banana bread|Custom cake/.test(q.ask)));
  assert.ok(!suggested.some((q) => q.target === 'brief:about'));
  // The page escapes everything it shows.
  assert.doesNotMatch(intakePage({ siteName: '<b>x</b>', brand: '#123456', questions: cleanQuestions([{ ask: '<img src=x onerror=1>' }]), action: '/q/a/b' }), /<img src=x/);
});

test('the owner sends a link, the client answers on it, and the site is updated', async () => {
  assert.equal((await call('POST', '/api/auth/signup', { email: 'maker@example.com', password: 'a-good-password-1', name: 'Maker' })).status, 200);
  const made = await call('POST', '/api/sites', { brief: { name: 'Sample Desserts', type: 'Bakery', phone: '876 555 0100', whatsapp: '876 555 0100' }, deferBuild: true });
  const id = made.json.site.id;
  await call('PUT', `/api/sites/${id}/shop`, { ordering: { enabled: true, items: [{ name: 'Banana bread' }] } });

  const none = await call('GET', `/api/sites/${id}/intake`);
  assert.equal(none.json.intake, null);
  assert.ok(none.json.suggested.some((q) => q.ask.includes('Banana bread')));

  const made2 = await call('POST', `/api/sites/${id}/intake`, { intro: 'Hi from your designer', questions: [
    { id: 'p', kind: 'price', ask: 'How much is the banana bread?', context: 'You said it is your best seller.', target: 'price:Banana bread' },
    { id: 'flav', kind: 'long', ask: 'Which flavours?', target: 'note' },
  ] });
  const url = new URL(made2.json.intake.url);
  assert.match(url.pathname, new RegExp(`^/q/${id}/`));

  // The client opens it without logging in.
  const saved = cookie;
  cookie = '';
  const page = await call('GET', url.pathname);
  assert.equal(page.status, 200);
  assert.match(page.text, /You said it is your best seller/);
  assert.match(page.text, /Hi from your designer/);
  assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal((await call('GET', `/q/${id}/0.forged`)).status, 404);
  assert.equal((await call('GET', url.pathname.replace(id, 'zzzzzz'))).status, 404, 'a token only opens its own site');

  const sent = await call('POST', url.pathname, { a_p: '1,500', a_flav: 'Vanilla, chocolate' }, true);
  assert.equal(sent.status, 200);
  assert.match(sent.text, /Price of Banana bread/);
  // Skipping a question later keeps the first answer.
  await call('POST', url.pathname, { a_p: '', a_flav: 'Vanilla, chocolate, rum' }, true);

  cookie = saved;
  const after = await call('GET', `/api/sites/${id}/intake`);
  assert.deepEqual(after.json.intake.items.map((q) => q.answer), ['1,500', 'Vanilla, chocolate, rum']);
  const shop = await call('GET', `/api/sites/${id}/shop`);
  assert.equal(shop.json.ordering.items[0].price, 1500);
  const draft = await call('GET', `/preview/${id}/`);
  assert.match(draft.text, /J\$1,500/, 'the order form on the draft shows the new price');

  // The admin sees every client's answers and where the data is stored; clients cannot.
  assert.equal((await call('GET', '/api/admin/records')).status, 403);
  cookie = '';
  assert.equal((await call('POST', '/api/auth/signup', { email: 'boss@example.com', password: 'a-good-password-9', name: 'Boss' })).status, 200);
  const rec = await call('GET', '/api/admin/records');
  assert.equal(rec.status, 200);
  assert.equal(rec.json.storage.persistent, false, 'the test server keeps data in memory, and says so');
  const mine = rec.json.intakes.find((i) => i.siteId === id);
  assert.deepEqual(mine.items.map((x) => x.answer), ['1,500', 'Vanilla, chocolate, rum']);
  const csv = await call('GET', '/api/admin/records.csv');
  assert.match(csv.text, /Assistant answer/);
  assert.match(csv.text, /Vanilla, chocolate, rum/);
});
