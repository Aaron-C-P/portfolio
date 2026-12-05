// The business document pipeline (template, DOCX/PDF/text reading, mapping to a brief, follow-up questions),
// the component library, the QR code and signed preview links.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { templateDocx, templateText, extractBrief, zip, unzip, SECTIONS } from '../src/documents.js';
import { renderSite, designSpec } from '../src/library.js';
import { checkPage } from '../src/qa.js';
import { qrMatrix, qrSvg } from '../src/qr.js';
import { shareToken, verifyShare, isLocalUrl } from '../src/share.js';

const ANSWERS = {
  'Business name': ['Island Threads'], Industry: ['Clothing boutique'], 'Business description': ['Island-made clothing in bold colour for every day.'],
  Services: ['Alterations | Hemming and fitting', 'Custom orders | Made to measure'], Products: ['Linen shirt | $6,500 | Relaxed fit'],
  Pricing: ['Alteration | $1,000 | Hem or taper'], 'Phone number': ['876 555 0143'], 'Email address': ['shop@example.com'], 'Business location': ['Ocho Rios'],
  'Brand colours': ['#be185d'], 'Preferred website style': ['Elegant'], Testimonials: ['Great quality! | Sam'], 'Frequently asked questions': ['Do you ship? | Yes, island-wide.'],
  'Main call to action': ['Shop now'],
};
const xmlEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// A DOCX shaped like what Word produces after someone fills the template in: label cell, tip, answer cell.
function filledDocx(answers) {
  const p = (t) => `<w:p><w:r><w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r></w:p>`;
  const rows = SECTIONS.flatMap((s) => s.fields).map((f) => `<w:tr><w:tc>${p(f.label)}${p('Tip: ' + f.hint)}</w:tc><w:tc>${(answers[f.label] || []).map(p).join('')}${answers[f.label] ? '' : '<w:p/>'}</w:tc></w:tr>`).join('');
  const doc = `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${p('Business information form')}<w:tbl>${rows}</w:tbl></w:body></w:document>`;
  return zip({ '[Content_Types].xml': '<Types/>', 'word/document.xml': doc });
}

test('the template is a valid zip with a readable form, and a blank copy recognises every field but invents nothing', () => {
  const buf = templateDocx();
  assert.equal(buf.readUInt32LE(0), 0x04034b50, 'zip signature');
  assert.ok(unzip(buf)['word/document.xml'].toString().includes('Business name'));
  const r = extractBrief('form.docx', buf);
  assert.equal(r.brief.name, '', 'blank form gives no name');
  assert.ok(r.recognised >= 20, 'all fields are recognised by label');
  assert.ok(r.questions.some((q) => q.key === 'name'), 'asks for the missing name');
  assert.match(templateText(), /Business name/);
});

test('a filled DOCX becomes a complete brief, and only real gaps become questions', () => {
  const r = extractBrief('my-business.docx', filledDocx(ANSWERS));
  const b = r.brief;
  assert.equal(b.name, 'Island Threads');
  assert.equal(b.phone, '876 555 0143');
  assert.deepEqual(b.services[0], { title: 'Alterations', desc: 'Hemming and fitting' });
  assert.deepEqual(b.products[0], { name: 'Linen shirt', price: '$6,500', desc: 'Relaxed fit' });
  assert.equal(b.pricing[0].price, '$1,000');
  assert.deepEqual(b.faqs[0], { q: 'Do you ship?', a: 'Yes, island-wide.' });
  assert.equal(b.testimonials[0].by, 'Sam');
  assert.equal(b.cta, 'Shop now');
  const keys = r.questions.map((q) => q.key);
  assert.ok(!keys.includes('name') && !keys.includes('contact') && !keys.includes('services'), 'does not ask for what was given');
  assert.ok(keys.includes('images'), 'asks for photos');
  assert.ok(!r.brief.hours, 'hours were not invented');
});

test('plain text answers work too, and unknown file types are refused', () => {
  const txt = Object.entries(ANSWERS).map(([k, v]) => `${k}\n${v.join('\n')}`).join('\n\n');
  assert.equal(extractBrief('x.txt', Buffer.from(txt)).brief.name, 'Island Threads');
  assert.throws(() => extractBrief('x.exe', Buffer.from('MZ....................')), /DOCX, PDF or text/);
  assert.throws(() => extractBrief('x.docx', Buffer.from('this is not a zip file at all, really')), /DOCX/);
});

test('a PDF with a compressed text stream is read', () => {
  const lines = Object.entries(ANSWERS).flatMap(([k, v]) => [k, ...v]);
  const content = 'BT /F1 12 Tf\n' + lines.map((l, i) => `1 0 0 1 72 ${800 - i * 14} Tm (${l.replace(/[()\\]/g, '\\$&')}) Tj`).join('\n') + '\nET';
  const z = zlib.deflateSync(Buffer.from(content));
  const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n1 0 obj\n<< /Filter /FlateDecode /Length ' + z.length + ' >>\nstream\n', 'latin1'), z, Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1')]);
  const r = extractBrief('form.pdf', pdf);
  assert.equal(r.brief.name, 'Island Threads');
  assert.equal(r.brief.email, 'shop@example.com');
});

test('the library picks different layouts for different businesses, and never invents sections', () => {
  const kinds = {
    restaurant: { name: 'Jerk Hut', type: 'Restaurant', products: [{ name: 'Jerk', price: '$1' }] },
    consulting: { name: 'Ridge Advisory', type: 'Business consulting' },
    clothing: { name: 'Island Threads', type: 'Clothing boutique', products: [{ name: 'Shirt' }] },
    tech: { name: 'Byte Support', type: 'IT support' },
  };
  const specs = Object.fromEntries(Object.entries(kinds).map(([k, b]) => [k, designSpec(b)]));
  assert.equal(specs.restaurant.hero, 'slideshow');
  assert.equal(specs.consulting.hero, 'centered');
  assert.equal(specs.tech.hero, 'dark');
  assert.notDeepEqual(specs.restaurant.sections, specs.consulting.sections);
  for (const [k, b] of Object.entries(kinds)) {
    const html = renderSite(b);
    assert.ok(!html.includes('<blockquote'), `${k}: no invented reviews`);
    assert.ok(!html.includes('class="ptable"'), `${k}: no invented prices`);
    assert.ok(!html.includes('<details'), `${k}: no invented FAQ`);
  }
});

test('a rendered site is animated without scripts, works on phones, and passes the SEO, quality and responsive checks', () => {
  const brief = { name: 'Fresh Cutz', type: 'Barber shop', location: 'Kingston', phone: '876 555 0142', whatsapp: '876 555 0142', email: 'a@example.com',
    description: 'Sharp cuts, clean fades and a chair with your name on it, seven days a week.',
    pricing: [{ name: 'Fade', price: '$2,000', desc: 'Line-up included' }], faqs: [{ q: 'Walk-ins?', a: 'Yes.' }], testimonials: [{ quote: 'Great!', by: 'Sam' }] };
  const html = renderSite(brief);
  assert.match(html, /@keyframes sw/, 'slideshow keyframes');
  assert.match(html, /animation-timeline:view\(\)/, 'scroll animations');
  assert.match(html, /prefers-reduced-motion/, 'reduced motion respected');
  assert.match(html, /class="tablewrap/, 'tables are wrapped');
  assert.match(html, /data-label="Price"/, 'table cells can stack on phones');
  assert.ok(!/<script(?![^>]*ld\+json)/.test(html), 'no JavaScript');
  assert.ok(Buffer.byteLength(html) < 60_000);
  const report = checkPage(html, brief);
  for (const g of Object.values(report)) assert.deepEqual(g.failed, []);
  assert.ok(html.includes('<script type="application/ld+json">') && !/<\/script>[^]*<\/script>[^]*<\/script>/.test(html));
});

test('owner text cannot break out of the page', () => {
  const html = renderSite({ name: '<script>alert(1)</script>', type: 'Shop', description: '"><img src=x onerror=alert(1)>', tagline: '<b>x</b>', services: [{ title: '<i>t</i>', desc: '</div>' }], faqs: [{ q: '<u>', a: '<u>' }] });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!/<img src=x/.test(html));
  assert.ok(!html.includes('<b>x</b>'));
});

test('QR codes: right size, finder patterns present, SVG well formed', () => {
  const m = qrMatrix('https://example.com/p/abc/xyz/');
  assert.equal(m.length, 17 + 4 * Math.round((m.length - 17) / 4));
  for (const [x, y] of [[0, 0], [m.length - 7, 0], [0, m.length - 7]]) {
    assert.ok(m[y][x] && m[y][x + 6] && m[y + 6][x] && m[y + 6][x + 6] && !m[y + 1][x + 1] && m[y + 3][x + 3], 'finder pattern');
  }
  const svg = qrSvg('https://example.com/');
  assert.match(svg, /^<svg[^>]+viewBox/);
  assert.throws(() => qrMatrix('x'.repeat(400)), /too long/);
});

test('preview links are signed, expire, and cannot be moved to another site', () => {
  const t = shareToken('site1');
  assert.ok(verifyShare('site1', t));
  assert.ok(!verifyShare('site2', t), 'bound to one site');
  assert.ok(!verifyShare('site1', t.slice(0, -2) + 'zz'), 'tamper-proof');
  assert.ok(!verifyShare('site1', shareToken('site1', -1000)), 'expires');
  assert.ok(isLocalUrl('http://localhost:3000/x') && isLocalUrl('http://192.168.1.5/x') && !isLocalUrl('https://webber-beryl.vercel.app/x'));
});
