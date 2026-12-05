// Business information document: the owner downloads a structured template (DOCX or plain text), fills it in and uploads
// it back. We read DOCX, PDF and text/Markdown, map the answers onto the brief, and report what is still missing.
// No dependencies: a DOCX is a zip of XML, and a text PDF is flate-compressed content streams, both readable with node:zlib.
import zlib from 'node:zlib';
import { cleanBrief, missingInfo } from './brief.js';

// ---------- the form: one list drives the template, the reader and the field mapping ----------
export const SECTIONS = [
  { title: 'About your business', fields: [
    { key: 'name', label: 'Business name', hint: 'The name customers know you by.' },
    { key: 'type', label: 'Industry', hint: 'For example: barber shop, restaurant, accountant, clothing store, IT support.' },
    { key: 'description', label: 'Business description', hint: 'Two or three sentences: what you do and who it is for.' },
    { key: 'tagline', label: 'Tagline', hint: 'Optional. A short slogan. Leave blank and we will use your business name.' },
    { key: 'about', label: 'About your business', hint: 'Your story: how you started, what makes you different.' },
    { key: 'audience', label: 'Target customers', hint: 'Who do you want to attract? For example: families in Kingston, small businesses.' } ] },
  { title: 'What you sell', fields: [
    { key: 'services', label: 'Services', hint: 'One per line: Service name | short description', list: true },
    { key: 'products', label: 'Products', hint: 'One per line: Product name | price | short description', list: true },
    { key: 'pricing', label: 'Pricing', hint: 'One per line: Item | price | what is included', list: true } ] },
  { title: 'Contact and location', fields: [
    { key: 'phone', label: 'Phone number', hint: 'Exactly as customers should dial it.' },
    { key: 'whatsapp', label: 'WhatsApp number', hint: 'Leave blank if the same as your phone, or you do not use WhatsApp.' },
    { key: 'email', label: 'Email address', hint: 'Enquiries from the website will go here.' },
    { key: 'location', label: 'Business location', hint: 'Town or full address. Write “online only” if you have no premises.' },
    { key: 'hours', label: 'Opening hours', hint: 'For example: Mon to Sat 9am to 6pm.' } ] },
  { title: 'Look and feel', fields: [
    { key: 'color', label: 'Brand colours', hint: 'A colour name or a hex code like #0f766e.' },
    { key: 'vibe', label: 'Preferred website style', hint: 'Choose one: Modern, Bold, Elegant or Playful.' },
    { key: 'logo', label: 'Logo and images', hint: 'Do not paste pictures here. Upload your logo and photos on the next step, after this document.', skip: true } ] },
  { title: 'Online presence', fields: [
    { key: 'instagram', label: 'Instagram', hint: 'Your @handle.' },
    { key: 'facebook', label: 'Facebook', hint: 'Full link to your page.' },
    { key: 'tiktok', label: 'TikTok', hint: 'Your @handle or link.' },
    { key: 'linkedin', label: 'LinkedIn', hint: 'Full link.' },
    { key: 'website', label: 'Current website', hint: 'If you have one.' } ] },
  { title: 'Marketing', fields: [
    { key: 'goals', label: 'Marketing objectives', hint: 'What should the website achieve? For example: more bookings, phone calls, online orders.' },
    { key: 'cta', label: 'Main call to action', hint: 'The one thing you want visitors to do. For example: Book now, Get a quote, Order now.' },
    { key: 'testimonials', label: 'Testimonials', hint: 'Real customer reviews only. One per line: What they said | Customer name', list: true },
    { key: 'faqs', label: 'Frequently asked questions', hint: 'One per line: Question? | Answer', list: true } ] },
];
const FIELDS = SECTIONS.flatMap((s) => s.fields);
const byLabel = new Map(FIELDS.map((f) => [f.label.toLowerCase(), f]));

// ---------- minimal zip writer / reader ----------
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };

export function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content);
    const nm = Buffer.from(name);
    const deflated = zlib.deflateRawSync(data);
    const method = deflated.length < data.length ? 8 : 0;
    const body = method ? deflated : data;
    const crc = zlib.crc32(data);
    const head = Buffer.concat([u32(0x04034b50), u16(20), u16(0x0800), u16(method), u16(0), u16(0x21), u32(crc), u32(body.length), u32(data.length), u16(nm.length), u16(0), nm]);
    parts.push(head, body);
    central.push(Buffer.concat([u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(method), u16(0), u16(0x21), u32(crc), u32(body.length), u32(data.length), u16(nm.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), nm]));
    offset += head.length + body.length;
  }
  const cd = Buffer.concat(central);
  return Buffer.concat([...parts, cd, u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(cd.length), u32(offset), u16(0)]);
}

export function unzip(buf, { maxBytes = 20 * 1024 * 1024 } = {}) {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('That does not look like a DOCX file.');
  const n = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const out = {};
  let total = 0;
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    p += 46 + nlen + elen + clen;
    if (!/^word\/(document|header\d*|footer\d*)\.xml$/.test(name)) continue; // we only need the text
    const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    const raw = buf.subarray(start, start + csize);
    const data = method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: maxBytes }) : raw;
    total += data.length;
    if (total > maxBytes) throw new Error('That document is too large to read.');
    out[name] = data;
  }
  return out;
}

// ---------- DOCX template ----------
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}<w:sz w:val="${o.sz || 22}"/></w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
const para = (t, o = {}) => `<w:p><w:pPr><w:spacing w:before="${o.before ?? 60}" w:after="${o.after ?? 60}"/>${o.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.shade}"/>` : ''}</w:pPr>${t ? run(t, o) : ''}</w:p>`;
const cell = (inner, w, fill) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}</w:tcPr>${inner}</w:tc>`;
const border = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:color="D5D0E6"/>`).join('') + '</w:tblBorders>';

export function templateDocx() {
  const body = [
    para('Business information form', { b: true, sz: 44, color: '4B2BB5', after: 80 }),
    para('Fill in the right-hand column. Leave anything blank that does not apply: we will not invent details for you, we will ask instead.', { color: '5C557D' }),
    para('Keep the left-hand labels exactly as they are, because the platform reads this file by them. Lists take one item per line, with the parts separated by a | character. Save the file as DOCX (or export it as PDF) and upload it on the “Create a website” page.', { color: '5C557D', after: 160 }),
  ];
  for (const sec of SECTIONS) {
    body.push(para(sec.title, { b: true, sz: 30, color: '181230', before: 280, after: 100 }));
    const rows = sec.fields.map((f) => `<w:tr>${cell(para(f.label, { b: true }) + para(`Tip: ${f.hint}`, { i: true, sz: 18, color: '7A7396' }), 3600, 'F3F0FC')}${cell(para(f.skip ? 'Not needed here' : '', { color: '9A94B3', i: true }), 5760)}</w:tr>`).join('');
    body.push(`<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/>${border}<w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr>${rows}</w:tbl>`);
  }
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1000" w:right="1440" w:bottom="1000" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': doc,
  });
}

export function templateText() {
  const out = ['BUSINESS INFORMATION FORM', '', 'Write each answer on the lines under its label. Leave blank what does not apply: we will ask rather than invent.', 'Lists: one item per line, parts separated by |. Keep the labels exactly as they are.', ''];
  for (const sec of SECTIONS) {
    out.push(`## ${sec.title}`, '');
    for (const f of sec.fields) out.push(f.label, `Tip: ${f.hint}`, f.skip ? 'Not needed here' : '', '');
  }
  return out.join('\n');
}

// ---------- reading uploads ----------
const decodeXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');

export function docxLines(buf) {
  const files = unzip(buf);
  const doc = files['word/document.xml'];
  if (!doc) throw new Error('That DOCX has no readable text.');
  return doc.toString('utf8').split(/<\/w:p>/).map((p) =>
    decodeXml(p.replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n').replace(/<(?!w:t[ >])[^>]*>/g, '').replace(/<w:t[^>]*>([^<]*)<\/w:t>/g, '$1').replace(/<[^>]+>/g, ''))
      .replace(/ +/g, ' ').trim()).flatMap((l) => l.split('\n')).filter((l) => l.length);
}

// PDF: pull text out of flate-compressed content streams, using each font's ToUnicode map when there is one.
const hexToStr = (h, map) => {
  const clean = h.replace(/\s/g, '');
  if (map) {
    const w = map.width || 2;
    let s = '';
    for (let i = 0; i + w * 2 <= clean.length; i += w * 2) s += map.get(parseInt(clean.slice(i, i + w * 2), 16)) ?? '';
    return s;
  }
  let s = '';
  for (let i = 0; i + 2 <= clean.length; i += 2) s += String.fromCharCode(parseInt(clean.slice(i, i + 2), 16));
  return s;
};
const unescapePdf = (s) => s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[c] ?? (/^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : c)));
const cmapOf = (text) => {
  const map = new Map();
  let width = 2;
  const cr = text.match(/begincodespacerange\s*<([0-9a-fA-F]+)>/);
  if (cr) width = cr[1].length / 2;
  const uni = (h) => Buffer.from(h, 'hex').swap16 && Buffer.from(h.length % 4 ? h.padStart(h.length + 2, '0') : h, 'hex').swap16().toString('utf16le');
  for (const blk of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) map.set(parseInt(m[1], 16), uni(m[2]));
  for (const blk of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]*)\])/g)) {
      const a = parseInt(m[1], 16), b = parseInt(m[2], 16);
      if (m[3]) { const base = uni(m[3]); for (let c = a; c <= b; c++) map.set(c, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + c - a)); }
      else [...m[4].matchAll(/<([0-9a-fA-F]+)>/g)].forEach((d, i) => map.set(a + i, uni(d[1])));
    }
  map.width = width;
  return map;
};

export function pdfLines(buf) {
  const src = buf.toString('latin1');
  const objs = new Map();
  for (const m of src.matchAll(/(\d+)\s+0\s+obj([\s\S]*?)endobj/g)) {
    const body = m[2];
    const si = body.indexOf('stream');
    let stream = null;
    if (si >= 0) {
      const dict = body.slice(0, si);
      let from = si + 6;
      if (body[from] === '\r') from++;
      if (body[from] === '\n') from++;
      const raw = Buffer.from(body.slice(from, body.lastIndexOf('endstream')), 'latin1');
      try { stream = /FlateDecode/.test(dict) ? zlib.inflateSync(raw, { maxOutputLength: 20 * 1024 * 1024 }) : raw; } catch { stream = null; }
    }
    objs.set(+m[1], { dict: si >= 0 ? body.slice(0, si) : body, stream });
  }
  // font resource name -> ToUnicode map
  const fontMaps = new Map();
  for (const { dict } of objs.values()) {
    const fm = dict.match(/\/Font\s*<<([^>]*)>>/);
    if (!fm) continue;
    for (const f of fm[1].matchAll(/\/(\w+)\s+(\d+)\s+0\s+R/g)) {
      const tu = objs.get(+f[2])?.dict.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
      const cm = tu && objs.get(+tu[1])?.stream;
      if (cm) fontMaps.set(f[1], cmapOf(cm.toString('latin1')));
    }
  }
  if (!fontMaps.size) for (const [, o] of objs) { const tu = o.dict.match(/\/ToUnicode\s+(\d+)\s+0\s+R/); if (tu && objs.get(+tu[1])?.stream) fontMaps.set(`_${fontMaps.size}`, cmapOf(objs.get(+tu[1]).stream.toString('latin1'))); }
  const lines = [];
  for (const { stream } of objs.values()) {
    if (!stream) continue;
    const t = stream.toString('latin1');
    if (!/\bBT\b/.test(t)) continue;
    let cur = '';
    let map = null;
    const flush = () => { if (cur.trim()) lines.push(cur.trim()); cur = ''; };
    for (const m of t.matchAll(/\/(\w+)\s+[\d.]+\s+Tf|\[((?:[^\]\\]|\\.)*)\]\s*TJ|\(((?:[^()\\]|\\.)*)\)\s*(?:Tj|'|")|<([0-9a-fA-F\s]+)>\s*Tj|(T\*|ET|[\d.-]+\s+[\d.-]+\s+T[dD]|[\d.\s-]+\s+Tm)/g)) {
      if (m[1]) map = fontMaps.get(m[1]) || (fontMaps.size === 1 ? [...fontMaps.values()][0] : null);
      else if (m[2] != null) cur += [...m[2].matchAll(/\(((?:[^()\\]|\\.)*)\)|<([0-9a-fA-F\s]+)>|(-?\d+(?:\.\d+)?)/g)].map((p) => (p[1] != null ? unescapePdf(p[1]) : p[2] != null ? hexToStr(p[2], map) : Number(p[3]) < -250 ? ' ' : '')).join('');
      else if (m[3] != null) cur += unescapePdf(m[3]);
      else if (m[4]) cur += hexToStr(m[4], map);
      else if (m[5]) { if (/Td|TD|Tm|T\*|ET/.test(m[5])) { if (!/^\s*[\d.-]+\s+0\s+T[dD]/.test(m[5])) flush(); } }
    }
    flush();
  }
  return lines;
}

/** Read an uploaded file (by its name) into trimmed text lines. */
export function readLines(name, buf) {
  const ext = String(name || '').toLowerCase().match(/\.(\w+)$/)?.[1];
  if (ext === 'docx') return docxLines(buf);
  if (ext === 'pdf') return pdfLines(buf);
  if (['txt', 'md', 'text'].includes(ext)) return buf.toString('utf8').split(/\r?\n/).map((l) => l.replace(/^#+\s*/, '').trim());
  throw new Error('Please upload a DOCX, PDF or text file. (Old .doc files: open in Word and save as DOCX.)');
}

const isTip = (l) => /^tip:/i.test(l) || /^not needed here$/i.test(l);
const parts = (l) => l.split('|').map((s) => s.trim());

/** Turn the flat lines into { field: [answer lines] } using the form's labels. */
export function answersFrom(lines) {
  const out = {};
  let cur = null;
  for (const raw of lines) {
    const l = raw.trim();
    const f = byLabel.get(l.replace(/[:：]\s*$/, '').toLowerCase());
    if (f && !isTip(l)) { cur = f.key; out[cur] ??= []; continue; }
    if (!cur || !l || isTip(l)) continue;
    if (SECTIONS.some((s) => s.title.toLowerCase() === l.toLowerCase())) { cur = null; continue; }
    out[cur].push(l);
  }
  return out;
}

export function briefFromAnswers(a) {
  const text = (k) => (a[k] || []).join(' ').trim();
  const rows = (k) => (a[k] || []).map(parts);
  return cleanBrief({
    ...Object.fromEntries(FIELDS.filter((f) => !f.list && !f.skip).map((f) => [f.key, text(f.key)])),
    services: rows('services').map(([title, desc]) => ({ title, desc })),
    products: rows('products').map(([name, price, desc]) => ({ name, price, desc })),
    pricing: rows('pricing').map(([name, price, desc]) => ({ name, price, desc })),
    testimonials: rows('testimonials').map(([quote, by]) => ({ quote, by })),
    faqs: rows('faqs').map(([q, ans]) => ({ q, a: ans })),
  });
}

/** Full pipeline: file -> brief + what was found + follow-up questions for what is missing. */
export function extractBrief(name, buf) {
  const lines = readLines(name, buf);
  const answers = answersFrom(lines);
  const found = Object.keys(answers).filter((k) => answers[k].length);
  const brief = briefFromAnswers(answers);
  return { brief, found, recognised: Object.keys(answers).length, lines: lines.length, questions: missingInfo(brief), text: lines.join('\n').slice(0, 12000) };
}
