// Online ordering: the owner opens ordering, a customer orders from the published site with a plain form post,
// prices come from the server, duplicates and spam are stopped, and the owner manages the order.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DB_MEMORY = '1';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'webber-orders-'));
process.env.STORAGE_DRIVER = 'local';
delete process.env.OPENROUTER_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
process.env.APP_URL = 'http://localhost:0';

const { app } = await import('../src/server.js');
const { renderSite } = await import('../src/library.js');
const { checkPage } = await import('../src/qa.js');
const { setOrderSection, applyDesign } = await import('../src/design.js');
const { cleanOrdering, readOrder, thankYouPage } = await import('../src/shop.js');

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

class Visitor {
  cookie = '';
  constructor(ip = '198.51.100.1') { this.ip = ip; }
  async call(method, url, body, form = false) {
    const res = await fetch(base + url, {
      method,
      headers: { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json', cookie: this.cookie, 'x-forwarded-for': this.ip },
      body: body ? (form ? new URLSearchParams(body).toString() : JSON.stringify(body)) : undefined,
      redirect: 'manual',
    });
    const set = res.headers.getSetCookie?.() || [];
    if (set.length) this.cookie = set.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text, type: res.headers.get('content-type') };
  }
}

const MENU = {
  enabled: true, heading: 'Christmas orders are open', deadline: 'Order by 20 December', fulfilment: 'both', currency: 'J$',
  items: [{ name: 'Strawberry cheesecake loaf', price: '3,500', desc: 'Whipped cream and strawberry glaze' }, { name: 'Strawberry jelly cake', price: 6000 }, { name: 'Rum cake', price: 4000, soldOut: true }],
  payment: { bank: 'Test Bank', accountName: 'Sample Owner', accountNumber: '000-TEST-000', accountType: 'Savings', note: 'Full payment confirms your order.' },
};

test('the order form renders without scripts, near the top, and the page still passes its checks', () => {
  const brief = { name: 'Sample Desserts', type: 'Bakery', phone: '876 555 0100', whatsapp: '876 555 0100', description: 'Custom desserts made to order for every celebration, big or small.', ordering: cleanOrdering(MENU) };
  const html = renderSite(brief);
  const ids = [...html.matchAll(/<!--s:([a-z]+)-->/g)].map((m) => m[1]);
  assert.ok(ids.indexOf('order') <= 1, 'order form near the top');
  assert.match(html, /<form class="oform" method="post" action="order">/);
  assert.match(html, /href="#order">Order now</);
  assert.match(html, /J\$3,500/);
  assert.match(html, /Sold out/);
  for (const g of Object.values(checkPage(html, brief))) assert.deepEqual(g.failed, []);
  // Turning it off removes the form and the menu link; turning it on puts them back into an existing page.
  const off = setOrderSection(html, { ...brief, ordering: { ...brief.ordering, enabled: false } });
  assert.ok(!off.includes('<!--s:order-->') && !off.includes('href="#order">Order<'));
  const plain = renderSite({ ...brief, ordering: undefined });
  const on = setOrderSection(applyDesign(plain, { color: '#be185d' }), brief);
  assert.ok(on.includes('<!--s:order-->') && on.includes('.oform{') && on.includes('href="#order">Order<'));
  assert.ok(on.includes('--brand:#be185d'), 'design choices kept');
});

test('orders are priced by the server and checked', () => {
  const o = cleanOrdering(MENU);
  const [a, b, c] = o.items;
  const ok = readOrder(o, { [`q_${a.id}`]: '2', [`q_${b.id}`]: '1', name: 'Kim', phone: '876 555 0199', fulfilment: 'pickup', price: '1' });
  assert.equal(ok.order.total, 13000);
  assert.equal(readOrder(o, { [`q_${c.id}`]: '1', name: 'Kim', phone: '8765550199' }).error.includes('sold out'), true);
  assert.match(readOrder(o, { name: 'Kim', phone: '8765550199' }).error, /at least one/);
  assert.match(readOrder(o, { [`q_${a.id}`]: '1', name: 'Kim', phone: '12' }).error, /phone/);
  assert.match(readOrder(o, { [`q_${a.id}`]: '1', name: 'Kim', phone: '8765550199', fulfilment: 'delivery' }).error, /address/);
  assert.match(readOrder(o, { [`q_${a.id}`]: '99', name: 'Kim', phone: '8765550199' }).error, /up to/);
  assert.equal(readOrder(o, { [`q_${a.id}`]: '1', name: 'Bot', phone: '8765550199', website: 'http://spam' }).spam, true);
});

test('items without a price are confirmed by the owner, never shown as J$0', () => {
  const o = cleanOrdering({ ...MENU, items: [{ name: 'Custom cake' }], payment: {} });
  const { order } = readOrder(o, { [`q_${o.items[0].id}`]: '1', name: 'Kim', phone: '8765550199' });
  const html = thankYouPage({ siteName: 'Sample Desserts', brand: '#b8892f', o, order, ref: 'SD-1234', whatsapp: '876 555 0100', homeHref: '/' });
  assert.doesNotMatch(html, /J\$0/);
  assert.match(html, /We’ll confirm the price/);
  assert.match(html, /Confirm my order on WhatsApp/);
});

test('a customer orders from the live site, and the owner manages it', async () => {
  const owner = new Visitor();
  assert.equal((await owner.call('POST', '/api/auth/signup', { email: 'baker@example.com', password: 'a-good-password-1', name: 'Baker' })).status, 200);
  const made = await owner.call('POST', '/api/sites', { brief: { name: 'Sample Desserts', type: 'Bakery', phone: '876 555 0100', whatsapp: '876 555 0100' }, deferBuild: true });
  const id = made.json.site.id;
  const slug = made.json.site.slug;

  // Closed until the owner opens it.
  const shop0 = await owner.call('GET', `/api/sites/${id}/shop`);
  assert.equal(shop0.json.ordering.enabled, false);
  assert.equal((await owner.call('PUT', `/api/sites/${id}/shop`, { ordering: { enabled: true, items: [{ name: 'Gone', soldOut: true }] } })).status, 400, 'needs something to sell');
  const saved = await owner.call('PUT', `/api/sites/${id}/shop`, { ordering: MENU });
  assert.equal(saved.status, 200);
  const items = saved.json.ordering.items;
  assert.equal((await owner.call('POST', `/api/sites/${id}/publish`)).status, 200);
  const live = await new Visitor().call('GET', `/s/${slug}/`);
  assert.match(live.text, /action="order"/);

  // A customer orders with a plain form post, trying to set their own price.
  const customer = new Visitor('198.51.100.7');
  const form = { [`q_${items[0].id}`]: '2', [`q_${items[1].id}`]: '1', name: 'Kim Brown', phone: '876 555 0199', fulfilment: 'delivery', address: '1 Main St', wanted: '24 Dec', notes: 'Merry Christmas on top', total: '1' };
  const r = await customer.call('POST', `/s/${slug}/order`, form, true);
  assert.equal(r.status, 200);
  assert.match(r.type, /html/);
  assert.match(r.text, /Your order is in/);
  assert.match(r.text, /J\$13,000/, 'server price, not the form');
  assert.match(r.text, /000-TEST-000/, 'payment details shown after ordering');
  assert.match(r.text, /wa\.me\/18765550100/);
  const ref = r.text.match(/class="ref">([A-Z]+-\d+)</)[1];

  // The same order sent again (a refresh) is not stored twice.
  const again = await customer.call('POST', `/s/${slug}/order`, form, true);
  assert.ok(again.text.includes(ref));
  // Mistakes come back as a readable page; spam is dropped quietly.
  assert.equal((await customer.call('POST', `/s/${slug}/order`, { name: 'Kim', phone: '8765550199' }, true)).status, 400);
  await customer.call('POST', `/s/${slug}/order`, { [`q_${items[0].id}`]: '1', name: 'Bot', phone: '8765550111', website: 'x' }, true);

  const list = await owner.call('GET', `/api/sites/${id}/orders`);
  assert.equal(list.json.orders.length, 1);
  const order = list.json.orders[0];
  assert.equal(order.ref, ref);
  assert.equal(order.total, 13000);
  assert.deepEqual(list.json.summary.toMake.map((m) => [m.name, m.qty]), [['Strawberry cheesecake loaf', 2], ['Strawberry jelly cake', 1]]);
  assert.equal(list.json.summary.unpaid, 13000);

  assert.equal((await owner.call('PATCH', `/api/sites/${id}/orders/${order.id}`, { status: 'paid' })).status, 200);
  assert.equal((await owner.call('PATCH', `/api/sites/${id}/orders/${order.id}`, { status: 'stolen' })).status, 400);
  const after = await owner.call('GET', `/api/sites/${id}/orders`);
  assert.equal(after.json.summary.paid, 13000);
  const csv = await owner.call('GET', `/api/sites/${id}/orders.csv`);
  assert.match(csv.text, new RegExp(ref));
  assert.match(csv.text, /Paid/);

  // Other owners can't see or touch these orders.
  const other = new Visitor('198.51.100.20');
  await other.call('POST', '/api/auth/signup', { email: 'other@example.com', password: 'a-good-password-2' });
  assert.equal((await other.call('GET', `/api/sites/${id}/orders`)).status, 404);
  assert.equal((await other.call('PATCH', `/api/sites/${id}/orders/${order.id}`, { status: 'cancelled' })).status, 404);

  // Closing ordering stops new orders even if an old copy of the page is still open somewhere.
  await owner.call('PUT', `/api/sites/${id}/shop`, { ordering: { ...MENU, enabled: false } });
  assert.equal((await customer.call('POST', `/s/${slug}/order`, form, true)).status, 409);
});
