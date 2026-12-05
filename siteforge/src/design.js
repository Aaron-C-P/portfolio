// Instant, AI-free design changes on a saved page: style direction (fonts, corners), brand colour, background tone,
// and the order and visibility of sections. They work on the page as it is now, so the owner's own text and photo
// edits are kept. Also: translating a page's words, and exporting the site as a ZIP of plain files.
//
// The library draws every page with a `:root{...}` block of CSS variables, one Google Fonts link, and sections wrapped
// in <!--s:id--> … <!--/s:id--> markers. A hidden section is kept inside <template data-sf-hidden="id">, so it is not
// shown but nothing is lost, and showing it again puts it back exactly as it was.
import { VIBES, placeholderSvg } from './templates.js';
import { orderingOn, orderSection, ORDER_CSS } from './shop.js';

export const DIRECTIONS = {
  modern: { label: 'Modern', hint: 'Clean and confident' },
  studio: { label: 'Studio', hint: 'Minimal, lots of space' },
  elegant: { label: 'Elegant', hint: 'Serif headings, refined' },
  artisan: { label: 'Artisan', hint: 'Warm and handmade' },
  bold: { label: 'Bold', hint: 'Loud, strong headings' },
  playful: { label: 'Playful', hint: 'Round and friendly' },
};

export const TONES = {
  light: { label: 'Light', vars: { ink: '#14161c', muted: '#5b6170', bg: '#fbfaf7', card: '#fff', line: '#e8e5de' } },
  warm: { label: 'Warm', vars: { ink: '#2a1e14', muted: '#6b5a49', bg: '#f6efe4', card: '#fffaf2', line: '#e6d8c3' } },
  cool: { label: 'Cool', vars: { ink: '#0f1a2a', muted: '#55627a', bg: '#f2f5fa', card: '#fff', line: '#dce3ee' } },
  dark: { label: 'Dark', vars: { ink: '#f1efe9', muted: '#a8a59c', bg: '#111215', card: '#1b1d22', line: '#2d3037' },
    // Parts of the library use --ink as a dark background, or white buttons with --ink text; keep those readable.
    css: '.gallery{background:#050506}.hero .btn-primary,.ctaband .btn-primary{color:#111215}.card b{background:color-mix(in srgb,var(--brand) 22%,#111215)}' },
};

const ROOT_RE = /:root\{[^}]*\}/;
const FONT_LINK_RE = /<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]*" rel="stylesheet">/;
const BLOCK_RE = /(?:<template data-sf-hidden="([a-z]+)">\s*)?<!--s:([a-z]+)-->[\s\S]*?<!--\/s:\2-->(?:\s*<\/template>)?/g;

const getVar = (root, k) => (root.match(new RegExp(`--${k}:([^;}]+)`)) || [])[1]?.trim();
const setVar = (root, k, v) => (new RegExp(`--${k}:`).test(root) ? root.replace(new RegExp(`(--${k}:)[^;}]+`), `$1${v}`) : root.replace(/\}$/, `;--${k}:${v}}`));

/** What the page looks like now, read back from its own code. `supported` is false for pages not drawn by the library. */
export function readDesign(html) {
  const root = (String(html).match(ROOT_RE) || [])[0];
  if (!root) return { supported: false };
  const head = (getVar(root, 'head') || '').match(/'([^']+)'/)?.[1];
  const direction = Object.keys(VIBES).find((k) => VIBES[k].head === head) || null;
  const bg = getVar(root, 'bg');
  const tone = Object.keys(TONES).find((k) => TONES[k].vars.bg === bg) || 'light';
  const sections = [];
  for (const m of html.matchAll(BLOCK_RE)) if (!sections.some((s) => s.id === m[2])) sections.push({ id: m[2], hidden: !!m[1] });
  return { supported: true, direction, color: getVar(root, 'brand') || '#2563eb', tone, sections, lang: (html.match(/<html[^>]*\slang="([^"]+)"/) || [])[1] || 'en' };
}

const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c).toLowerCase() : null);

/** Apply design choices to a page. Anything not given is left alone. Returns the new HTML. */
export function applyDesign(html, { direction, color, tone, order, hidden } = {}) {
  let out = String(html);
  const m = out.match(ROOT_RE);
  if (!m) throw new Error('This page was not made with the Webber designer, so these controls cannot change it. Use "Redesign" to rebuild it.');
  let root = m[0];

  if (direction && VIBES[direction]) {
    const v = VIBES[direction];
    root = setVar(setVar(setVar(setVar(root, 'head', `'${v.head}',system-ui,sans-serif`), 'body', `'${v.body}',system-ui,sans-serif`), 'radius', v.radius), 'hw', String(v.weight));
    const link = `<link href="https://fonts.googleapis.com/css2?${v.fonts}&display=swap" rel="stylesheet">`;
    out = FONT_LINK_RE.test(out) ? out.replace(FONT_LINK_RE, link) : out.replace('</head>', `${link}\n</head>`);
  }
  const c = safeColor(color);
  if (c) {
    root = setVar(root, 'brand', c);
    out = out.replace(/(<meta name="theme-color" content=")[^"]*(")/, `$1${c}$2`);
    out = out.replace(/(\/_ph\/\d{2,4}x\d{2,4}\/[^"'?\s)]+\?c=)[0-9a-fA-F]{3,8}/g, `$1${c.slice(1)}`); // placeholder photos are tinted with the brand colour
  }
  if (tone && TONES[tone]) {
    for (const [k, v] of Object.entries(TONES[tone].vars)) root = setVar(root, k, v);
    out = out.replace(/<style data-sf-tone>[\s\S]*?<\/style>\n?/, '');
    if (TONES[tone].css) out = out.replace('</head>', `<style data-sf-tone>${TONES[tone].css}</style>\n</head>`);
  }
  out = out.replace(ROOT_RE, root);
  if (Array.isArray(order) || Array.isArray(hidden)) out = arrangeSections(out, order, hidden);
  return out;
}

// Reorder and show/hide sections. Content someone added between two sections stays attached to the one before it.
function arrangeSections(html, order, hidden) {
  const blocks = [...html.matchAll(BLOCK_RE)];
  if (!blocks.length) return html;
  const start = blocks[0].index;
  const last = blocks[blocks.length - 1];
  const end = last.index + last[0].length;
  const items = blocks.map((b, i) => {
    const next = blocks[i + 1];
    const tail = next ? html.slice(b.index + b[0].length, next.index) : '';
    const inner = b[0].replace(/^<template data-sf-hidden="[a-z]+">\s*/, '').replace(/\s*<\/template>$/, '');
    return { id: b[2], inner, extra: tail.trim() ? tail.trim() : '', hidden: !!b[1] };
  });
  const byId = new Map(items.map((it) => [it.id, it]));
  const ids = [...new Set([...(order || []).filter((id) => byId.has(id)), ...items.map((it) => it.id)])];
  const hide = Array.isArray(hidden) ? new Set(hidden) : null;
  const body = ids.map((id) => {
    const it = byId.get(id);
    const isHidden = hide ? hide.has(id) : it.hidden;
    const block = isHidden ? `<template data-sf-hidden="${id}">\n${it.inner}\n</template>` : it.inner;
    return it.extra ? `${block}\n${it.extra}` : block;
  }).join('\n\n');
  let out = html.slice(0, start) + body + html.slice(end);

  // The menu follows the same order, and hides links to hidden sections.
  out = out.replace(/(<nav class="links"[^>]*>)([\s\S]*?)(<\/nav>)/, (all, open, links, close) => {
    const anchors = [...links.matchAll(/<a href="#([a-z]+)"(?: hidden)?>([\s\S]*?)<\/a>/g)];
    if (!anchors.length) return all;
    const pos = (id) => { const i = ids.indexOf(id); return i < 0 ? 999 : i; };
    const sorted = anchors.sort((a, b) => pos(a[1]) - pos(b[1]));
    const isHidden = (id) => (hide ? hide.has(id) : byId.get(id)?.hidden);
    return open + sorted.map((a) => `<a href="#${a[1]}"${isHidden(a[1]) ? ' hidden' : ''}>${a[2]}</a>`).join('') + close;
  });
  if (!/a\[hidden\]\{display:none/.test(out)) out = out.replace('</head>', '<style>a[hidden]{display:none!important}</style>\n</head>');
  return out;
}

// ---------------------------------------------------------------------------------------------------
// The order form: put it in, refresh it, or take it out, leaving the rest of the page exactly as it is.
// ---------------------------------------------------------------------------------------------------
export function setOrderSection(html, brief) {
  let out = String(html);
  if (!ROOT_RE.test(out)) throw new Error('This page was not made with the Webber designer, so the order form cannot be added. Use "Redesign" first.');
  const on = orderingOn(brief);
  const existing = out.match(/(?:<template data-sf-hidden="order">\s*)?<!--s:order-->[\s\S]*?<!--\/s:order-->(?:\s*<\/template>)?/);
  if (!on) {
    if (existing) out = out.replace(existing[0], '');
    return out.replace(/<a href="#order"(?: hidden)?>[^<]*<\/a>/, '');
  }
  const block = `<!--s:order-->\n${orderSection(brief)}\n<!--/s:order-->`;
  if (existing) {
    const hidden = /^<template/.test(existing[0]);
    out = out.replace(existing[0], () => (hidden ? `<template data-sf-hidden="order">\n${block}\n</template>` : block));
  } else {
    // New: straight after the highlights bar (or the hero), where customers see it first.
    const after = out.match(/<!--\/s:trust-->/) || out.match(/<\/section>/);
    out = after ? out.slice(0, after.index + after[0].length) + `\n\n${block}` + out.slice(after.index + after[0].length) : out.replace('</main>', `${block}\n</main>`);
    out = out.replace(/(<nav class="links"[^>]*>)/, '$1<a href="#order">Order</a>');
  }
  if (!out.includes('.oform{')) out = out.replace('</head>', `<style data-sf-c="order">${ORDER_CSS}</style>\n</head>`);
  return out;
}

// ---------------------------------------------------------------------------------------------------
// Translation: the words on the page (text, alt text, title and description), never the code.
// ---------------------------------------------------------------------------------------------------
const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);|&#(\d+);/g, (m, n, d) => (d ? String.fromCodePoint(+d) : { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: '\u00a0' }[n]));
const encode = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const encodeAttr = (s) => encode(s).replace(/"/g, '&quot;');
const worthTranslating = (s) => /\p{L}{2,}/u.test(s) && !/^\s*(https?:\/\/|www\.|[\w.+-]+@[\w-]+\.)/i.test(s);

// Pieces of the page that hold words, each with a function to put the translation back.
function segments(html) {
  const bodyAt = html.search(/<body[\s>]/i);
  const segs = [];
  // Text between tags in the body, skipping <style> and <script>.
  const skip = [];
  for (const m of html.matchAll(/<(style|script)\b[\s\S]*?<\/\1>/gi)) skip.push([m.index, m.index + m[0].length]);
  const inSkip = (i) => skip.some(([a, b]) => i >= a && i < b);
  for (const m of html.matchAll(/>([^<>]+)</g)) {
    const at = m.index + 1;
    if (at < bodyAt || inSkip(at)) continue;
    const raw = m[1];
    const text = decode(raw).trim();
    if (!worthTranslating(text)) continue;
    segs.push({ at, len: raw.length, text, put: (t) => raw.replace(raw.trim(), encode(t)) });
  }
  for (const m of html.matchAll(/(\salt=")([^"]*)"/g)) {
    const at = m.index + m[1].length;
    const text = decode(m[2]).trim();
    if (worthTranslating(text) && !inSkip(at)) segs.push({ at, len: m[2].length, text, put: (t) => encodeAttr(t) });
  }
  const title = html.match(/<title>([^<]*)<\/title>/);
  if (title && worthTranslating(title[1])) segs.push({ at: title.index + 7, len: title[1].length, text: decode(title[1]), put: (t) => encode(t) });
  for (const m of html.matchAll(/(<meta (?:name="description"|property="og:(?:title|description)") content=")([^"]*)"/g)) {
    if (worthTranslating(m[2])) segs.push({ at: m.index + m[1].length, len: m[2].length, text: decode(m[2]), put: (t) => encodeAttr(t) });
  }
  return segs.sort((a, b) => a.at - b.at);
}

/** The unique strings a translation needs. */
export const translatableTexts = (html) => [...new Set(segments(html).map((s) => s.text))];

const LANG_CODES = { english: 'en', spanish: 'es', french: 'fr', portuguese: 'pt', german: 'de', italian: 'it', dutch: 'nl', 'haitian creole': 'ht', chinese: 'zh', japanese: 'ja', korean: 'ko', hindi: 'hi', arabic: 'ar' };
export const LANGUAGES = Object.keys(LANG_CODES).map((k) => k.replace(/\b\w/g, (c) => c.toUpperCase()));

/** Put translated strings back (a Map of original → translation) and set the page language. */
export function applyTranslation(html, map, language) {
  let out = '';
  let pos = 0;
  for (const s of segments(html)) {
    const t = map.get(s.text);
    if (!t || t === s.text) continue;
    out += html.slice(pos, s.at) + s.put(t);
    pos = s.at + s.len;
  }
  out += html.slice(pos);
  const code = LANG_CODES[String(language || '').toLowerCase()];
  if (code) out = out.replace(/<html([^>]*)>/i, (m, attrs) => `<html${attrs.replace(/\s(lang|dir)="[^"]*"/g, '')} lang="${code}"${code === 'ar' ? ' dir="rtl"' : ''}>`);
  return out;
}

// ---------------------------------------------------------------------------------------------------
// Export: the site as plain files that work on any static host.
// ---------------------------------------------------------------------------------------------------
/** Turn a draft into { 'index.html': …, 'assets/…': … }. `assets` maps 'assets/x.jpg' to its bytes. */
export function exportFiles(html, assets, siteName = 'website', orderUrl = '') {
  const files = {};
  const ph = new Map();
  let out = String(html)
    .replace(/<form class="oform" method="post" action="order">/g, orderUrl ? `<form class="oform" method="post" action="${orderUrl}">` : '$&') // orders still come to Webber
    .replace(/(?:https?:\/\/[^"'\s)]*)?\/(?:preview|s|p\/[^/]+)\/[^/"'\s)]+\/assets\//g, 'assets/')
    .replace(/\/_ph\/(\d{2,4}x\d{2,4})\/([^"'?\s)]+)(?:\?c=([0-9a-fA-F]{3,8}))?/g, (m, size, label, c) => {
      if (!ph.has(m)) {
        const file = `assets/placeholder-${ph.size + 1}.svg`;
        ph.set(m, file);
        files[file] = placeholderSvg(size, decodeURIComponent(label), c || '');
      }
      return ph.get(m);
    });
  files['index.html'] = out;
  for (const [p, body] of Object.entries(assets)) if (out.includes(p)) files[p] = body;
  files['README.txt'] = `${siteName}\n\nThis folder is your complete website: index.html and the assets folder.\n\nTo put it online, upload the whole folder to any static host, for example:\n- Netlify Drop (app.netlify.com/drop): drag the folder onto the page.\n- Cloudflare Pages, GitHub Pages or Vercel: create a project and upload these files.\n- Your own web host: upload everything to the public_html (or www) folder.\n\nOpen index.html in a browser to view it offline. Fonts load from Google Fonts when online.\nPictures named placeholder-*.svg are stand-ins: replace them with your own photos (same file name) or edit index.html.\n`;
  return files;
}
