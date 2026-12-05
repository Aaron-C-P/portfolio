// Instant design changes (style, colour, tone, section order/visibility), translation plumbing and ZIP export.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderSite } from '../src/library.js';
import { readDesign, applyDesign, translatableTexts, applyTranslation, exportFiles } from '../src/design.js';
import { checkPage } from '../src/qa.js';
import { zip } from '../src/documents.js';

const brief = { name: 'Fresh Cutz', type: 'Barber shop', location: 'Kingston', phone: '876 555 0142', whatsapp: '876 555 0142', email: 'a@example.com',
  description: 'Sharp cuts, clean fades and a chair with your name on it, seven days a week.',
  pricing: [{ name: 'Fade', price: '$2,000', desc: 'Line-up included' }], faqs: [{ q: 'Walk-ins?', a: 'Yes, any day.' }], testimonials: [{ quote: 'Great cut!', by: 'Sam' }] };
const page = renderSite(brief);
const sectionIds = (html) => [...html.matchAll(/<!--s:([a-z]+)-->/g)].map((m) => m[1]);

test('the design of a library page can be read back', () => {
  const d = readDesign(page);
  assert.equal(d.supported, true);
  assert.equal(d.tone, 'light');
  assert.match(d.color, /^#[0-9a-f]{6}$/i);
  assert.ok(d.sections.length >= 6 && d.sections.every((s) => !s.hidden));
  assert.equal(readDesign('<html><body>hand made</body></html>').supported, false);
});

test('style, colour and tone change in place and keep the owner’s edits', () => {
  const edited = page.replace('Sharp cuts, clean fades', 'My own words here');
  const out = applyDesign(edited, { direction: 'elegant', color: '#be185d', tone: 'dark' });
  assert.ok(out.includes('My own words here'), 'text edits kept');
  const d = readDesign(out);
  assert.equal(d.direction, 'elegant');
  assert.equal(d.color, '#be185d');
  assert.equal(d.tone, 'dark');
  assert.match(out, /family=Playfair\+Display/);
  assert.match(out, /<meta name="theme-color" content="#be185d">/);
  assert.equal((out.match(/data-sf-tone/g) || []).length, 1);
  const back = applyDesign(out, { tone: 'light' });
  assert.equal(readDesign(back).tone, 'light');
  assert.ok(!back.includes('data-sf-tone'), 'dark-only fixes removed');
  assert.throws(() => applyDesign('<html></html>', { color: '#000000' }), /not made with/);
});

test('sections can be reordered and hidden without losing anything, and the menu follows', () => {
  const ids = sectionIds(page);
  const order = [...ids].reverse();
  const out = applyDesign(page, { order, hidden: ['faq'] });
  assert.deepEqual(sectionIds(out), order);
  assert.ok(/<template data-sf-hidden="faq">/.test(out));
  assert.ok(/<a href="#faq" hidden>/.test(out), 'menu link hidden');
  const d = readDesign(out);
  assert.deepEqual(d.sections.filter((s) => s.hidden).map((s) => s.id), ['faq']);
  // Showing it again restores the exact section.
  const shown = applyDesign(out, { order: ids, hidden: [] });
  assert.deepEqual(sectionIds(shown), ids);
  assert.ok(!shown.includes('data-sf-hidden'));
  const block = (h) => h.match(/<!--s:faq-->[\s\S]*?<!--\/s:faq-->/)[0];
  assert.equal(block(shown), block(page));
  // The page still passes its checks after all that.
  for (const g of Object.values(checkPage(shown, brief))) assert.deepEqual(g.failed, []);
});

test('translation touches words only: text, alt text, title and description, never code or contact details', () => {
  const texts = translatableTexts(page);
  assert.ok(texts.includes('Walk-ins?') && texts.includes('Yes, any day.'));
  assert.ok(!texts.some((t) => /[{}]|@keyframes|animation/.test(t)), 'no CSS');
  assert.ok(!texts.includes('a@example.com'), 'emails left alone');
  const map = new Map(texts.map((t) => [t, `«${t}»`]));
  map.set('Walk-ins?', 'Sin cita <b>?'); // a translation with characters that must be escaped
  const out = applyTranslation(page, map, 'Spanish');
  assert.match(out, /<html lang="es">/);
  assert.ok(out.includes('Sin cita &lt;b&gt;?'));
  assert.ok(!out.includes('<b>?'));
  assert.match(out, /<title>«/);
  assert.equal(sectionIds(out).join(), sectionIds(page).join(), 'structure untouched');
  assert.equal(out.match(/<style>[\s\S]*?<\/style>/)[0], page.match(/<style>[\s\S]*?<\/style>/)[0], 'CSS untouched');
});

test('export gives plain files: placeholders become SVG files and uploaded photos are included', () => {
  const html = page.replace(/\/_ph\/1600x900\/slide-1\?c=[0-9a-f]+/, 'assets/me.jpg');
  const files = exportFiles(html, { 'assets/me.jpg': Buffer.from([0xff, 0xd8, 1, 2]), 'assets/unused.png': Buffer.from('x') }, 'Fresh Cutz');
  assert.ok(files['index.html'] && files['README.txt']);
  assert.ok(files['assets/me.jpg'] && !files['assets/unused.png'], 'only files the page uses');
  assert.ok(!files['index.html'].includes('/_ph/'), 'no links back to our server');
  assert.ok(Object.keys(files).some((f) => /^assets\/placeholder-\d+\.svg$/.test(f)));
  const buf = zip(files);
  assert.equal(buf.readUInt32LE(0), 0x04034b50, 'zip signature');
  for (const name of Object.keys(files)) assert.ok(buf.includes(Buffer.from(name)), `${name} is in the zip`);
});
