// The owner's assistant: a private link the site owner opens on their phone. It chats through the details the site still
// needs, one question at a time, and the answers go straight into the site (prices, delivery, about text) and the
// dashboard. Questions can be written from what the owner already said (voice notes, chats), so it never asks twice.
// Works without JavaScript too: the page is one plain form, and the script only turns it into a chat.
import { esc } from './html.js';
import { cleanOrdering } from './shop.js';
import { cleanBrief } from './brief.js';

const text = (v, n) => String(v ?? '').trim().slice(0, n);
const KINDS = new Set(['text', 'long', 'price', 'choice']);
const BRIEF_FIELDS = new Set(['about', 'hours', 'location', 'instagram', 'facebook', 'tiktok', 'email', 'tagline', 'description', 'extra']);
const ORDER_FIELDS = new Set(['deadline', 'deliveryNote', 'pickupNote', 'fulfilment', 'intro']);
export const INTAKE_TTL_MS = 60 * 24 * 3600 * 1000; // 60 days: long enough to answer at the owner's own pace

/** Questions as stored: trusted shape only. A target says where the answer goes. */
export function cleanQuestions(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).slice(0, 40).map((q, n) => {
    const kind = KINDS.has(q?.kind) ? q.kind : 'text';
    let id = text(q?.id, 24).replace(/[^a-z0-9_-]/gi, '') || `q${n + 1}`;
    while (seen.has(id)) id += 'x';
    seen.add(id);
    const target = text(q?.target, 120);
    return {
      id, kind,
      ask: text(q?.ask, 300),
      context: text(q?.context, 400),
      placeholder: text(q?.placeholder, 120),
      choices: kind === 'choice' ? (Array.isArray(q?.choices) ? q.choices : []).map((c) => text(c, 60)).filter(Boolean).slice(0, 6) : [],
      target: /^(price:|brief:|ordering:|note$)/.test(target) ? target : 'note',
      optional: !!q?.optional,
    };
  }).filter((q) => q.ask);
}

/** Questions worked out from what the site is missing, for owners nobody has written questions for. */
export function defaultQuestions(b) {
  const out = [];
  const add = (q) => out.push(q);
  for (const it of b.ordering?.items || []) if (!it.price && !/custom/i.test(it.name)) add({ kind: 'price', ask: `How much is the ${it.name}?`, target: `price:${it.id}`, placeholder: 'e.g. 3500' });
  if (b.ordering) {
    add({ kind: 'choice', ask: 'Do customers pick up, or do you deliver too?', choices: ['Pickup only', 'Delivery only', 'Both'], target: 'ordering:fulfilment' });
    add({ kind: 'long', ask: 'If you deliver: which areas, and what is the delivery fee?', target: 'ordering:deliveryNote', optional: true });
  }
  if (!b.location) add({ kind: 'text', ask: 'Which area or parish are you in? (No full address needed.)', target: 'brief:location' });
  if (!b.hours) add({ kind: 'text', ask: 'When can customers reach you or collect orders?', target: 'brief:hours', placeholder: 'e.g. Mon–Sat, 9am–6pm' });
  if (!b.about) add({ kind: 'long', ask: 'Tell customers a little about you: how you started and what makes your work different.', target: 'brief:about' });
  if (!b.instagram) add({ kind: 'text', ask: 'Your Instagram name, if you have one.', target: 'brief:instagram', optional: true, placeholder: '@yourname' });
  if (!b.email) add({ kind: 'text', ask: 'An email address for your login and order emails.', target: 'brief:email', optional: true });
  return cleanQuestions(out);
}

const priceOf = (v) => {
  const m = String(v || '').replace(/,/g, '').match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : 0;
};
const fulfilmentOf = (v) => (/both|and/i.test(v) ? 'both' : /deliver/i.test(v) ? 'delivery' : /pick/i.test(v) ? 'pickup' : '');

/** The item a price question points at: by id, or by name for questions written before the menu existed. */
const findItem = (items, key) => items.find((i) => i.id === key) || items.find((i) => i.name.toLowerCase() === key.toLowerCase());

/** Put answers into the brief. Only known targets change anything; the rest are kept as notes for the owner's builder. */
export function applyAnswers(brief, questions, answers) {
  const b = JSON.parse(JSON.stringify(brief || {}));
  let ordering = b.ordering ? JSON.parse(JSON.stringify(b.ordering)) : null;
  const changed = [];
  for (const q of questions) {
    const a = text(answers[q.id], 1500);
    if (!a) continue;
    const [kind, key] = [q.target.split(':')[0], q.target.slice(q.target.indexOf(':') + 1)];
    if (kind === 'price') {
      const p = priceOf(a);
      const it = ordering && findItem(ordering.items, key);
      if (it && p) { it.price = p; changed.push(`Price of ${it.name}`); }
      const prod = (b.products || []).find((x) => x.name.toLowerCase() === (it?.name || key).toLowerCase());
      if (prod && p) prod.price = `${ordering?.currency || 'J$'}${p.toLocaleString('en-US')}`;
    } else if (kind === 'brief' && BRIEF_FIELDS.has(key)) {
      b[key] = a;
      changed.push(key);
    } else if (kind === 'ordering' && ordering && ORDER_FIELDS.has(key)) {
      if (key === 'fulfilment') {
        const f = fulfilmentOf(a);
        if (f) { ordering.fulfilment = f; changed.push('Pickup and delivery'); }
      } else {
        ordering[key] = a;
        changed.push(key === 'deliveryNote' ? 'Delivery details' : key);
      }
    }
  }
  if (ordering) b.ordering = cleanOrdering(ordering);
  return { brief: cleanBrief(b), changed };
}

const CSS = `*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f3ee;color:#1d1a16;line-height:1.5}
main{max-width:40rem;margin:0 auto;padding:1.2rem 1rem 15rem}header{display:flex;align-items:center;gap:.7rem;padding:.4rem 0 1rem}
.av{width:2.6rem;height:2.6rem;border-radius:50%;display:grid;place-items:center;background:var(--b);color:#fff;font-weight:800;flex:none}
header b{display:block}header span{font-size:.85rem;color:#6b645a}
.q{background:#fff;border:1px solid #e7e1d8;border-radius:1rem;padding:1rem;margin:0 0 .9rem}.q legend{font-weight:700;padding:0;margin-bottom:.4rem}
.ctx{font-size:.9rem;color:#6b645a;margin:.1rem 0 .5rem}input[type=text],textarea{width:100%;font:inherit;padding:.7rem .8rem;border:1px solid #d9d1c5;border-radius:.7rem;background:#fff}
textarea{min-height:5.5rem}label.ch{display:inline-flex;gap:.4rem;align-items:center;margin:.2rem .8rem .2rem 0}
.btn{display:inline-flex;justify-content:center;align-items:center;gap:.4rem;border:0;border-radius:999px;padding:.8rem 1.3rem;font:inherit;font-weight:700;background:var(--b);color:#fff;cursor:pointer;text-decoration:none}
.btn.ghost{background:transparent;color:#1d1a16;border:1px solid #d9d1c5}.opt{font-weight:400;color:#8a8276;font-size:.85rem}
/* chat mode */
.chat .q{display:none}.log{display:grid;gap:.6rem}.bub{max-width:85%;padding:.7rem .95rem;border-radius:1.1rem;animation:in .35s ease-out both}
.bot{background:#fff;border:1px solid #e7e1d8;border-bottom-left-radius:.3rem}.me{background:var(--b);color:#fff;justify-self:end;border-bottom-right-radius:.3rem}
.bot small{display:block;color:#6b645a;margin-top:.25rem}.typing{display:inline-flex;gap:.25rem}.typing i{width:.45rem;height:.45rem;border-radius:50%;background:#bbb2a5;animation:dot 1s infinite}
.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}
.bar{position:fixed;inset:auto 0 0;background:#fffdf9;border-top:1px solid #e7e1d8;padding:.7rem 1rem calc(.7rem + env(safe-area-inset-bottom))}
.bar .in{max-width:40rem;margin:0 auto;display:grid;gap:.5rem}.bar .row{display:flex;gap:.5rem;flex-wrap:wrap}.bar .row .btn{flex:1}
.prog{height:3px;background:#ece5da;border-radius:3px;overflow:hidden}.prog span{display:block;height:100%;background:var(--b);transition:width .4s}
.chips{display:flex;flex-wrap:wrap;gap:.4rem}.chips button{border:1px solid var(--b);color:var(--b);background:#fff;border-radius:999px;padding:.5rem .9rem;font:inherit;font-weight:600}
@keyframes in{from{opacity:0;transform:translateY(6px)}}@keyframes dot{50%{opacity:.3;transform:translateY(-2px)}}
@media (prefers-reduced-motion:reduce){.bub{animation:none}.typing i{animation:none}}`;

/** The assistant page. */
export function intakePage({ siteName, brand, intro, questions, answers = {}, action }) {
  const b = /^#[0-9a-f]{6}$/i.test(brand || '') ? brand : '#b8892f';
  const fields = questions.map((q) => {
    const v = answers[q.id] || '';
    const input = q.kind === 'long'
      ? `<textarea name="a_${q.id}" placeholder="${esc(q.placeholder)}">${esc(v)}</textarea>`
      : q.kind === 'choice'
        ? q.choices.map((c) => `<label class="ch"><input type="radio" name="a_${q.id}" value="${esc(c)}" ${v === c ? 'checked' : ''}> ${esc(c)}</label>`).join('')
        : `<input type="text" name="a_${q.id}" value="${esc(v)}" placeholder="${esc(q.placeholder)}" ${q.kind === 'price' ? 'inputmode="decimal"' : ''}>`;
    return `<fieldset class="q" data-q="${q.id}" data-kind="${q.kind}" data-optional="${q.optional ? 1 : 0}" data-choices="${esc(JSON.stringify(q.choices))}">
  <legend>${esc(q.ask)}${q.optional ? ' <span class="opt">(optional)</span>' : ''}</legend>${q.context ? `<p class="ctx">${esc(q.context)}</p>` : ''}${input}</fieldset>`;
  }).join('\n');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Your website assistant · ${esc(siteName)}</title><style>:root{--b:${b}}${CSS}</style></head>
<body><main><header><div class="av" aria-hidden="true">${esc(siteName.slice(0, 1).toUpperCase())}</div><div><b>${esc(siteName)} · website assistant</b><span>Your answers go straight into your website.</span></div></header>
<p data-intro>${esc(intro || `Hi! I have a few questions to finish your website. Answer what you can; you can skip anything and come back later.`)}</p>
<form method="post" action="${esc(action)}" data-form>
${fields}
<div class="log" data-log aria-live="polite"></div>
<p data-plain><button class="btn">Send my answers</button></p>
</form></main>
<script>
(() => {
  const form = document.querySelector('[data-form]'), log = document.querySelector('[data-log]');
  const qs = [...form.querySelectorAll('.q')];
  if (!qs.length) return;
  document.body.classList.add('chat');
  document.querySelector('[data-plain]').hidden = true;
  document.querySelector('[data-intro]').hidden = true;
  const bar = document.createElement('div'); bar.className = 'bar';
  bar.innerHTML = '<div class="in"><div class="prog"><span></span></div><div data-ctl></div></div>';
  document.body.append(bar);
  const ctl = bar.querySelector('[data-ctl]'), prog = bar.querySelector('.prog span');
  const bubble = (cls, html) => { const d = document.createElement('div'); d.className = 'bub ' + cls; d.innerHTML = html; log.append(d); d.scrollIntoView({ behavior: 'smooth', block: 'end' }); return d; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const say = (html, wait = 650) => new Promise((r) => { const t = bubble('bot', '<span class="typing"><i></i><i></i><i></i></span>'); setTimeout(() => { t.innerHTML = html; t.scrollIntoView({ behavior: 'smooth', block: 'end' }); r(); }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : wait); });
  const field = (q) => q.querySelector('input[type=text],textarea');
  let i = 0;
  async function ask() {
    prog.style.width = Math.round((i / qs.length) * 100) + '%';
    if (i >= qs.length) {
      await say('That is everything. Thank you! Press <b>Send</b> and your answers go into your website.');
      ctl.innerHTML = '<div class="row"><button class="btn" data-send>Send my answers</button></div>';
      ctl.querySelector('[data-send]').onclick = () => form.submit();
      return;
    }
    const q = qs[i], kind = q.dataset.kind, opt = q.dataset.optional === '1';
    const ctx = q.querySelector('.ctx');
    await say(esc(q.querySelector('legend').childNodes[0].textContent.trim()) + (ctx ? '<small>' + esc(ctx.textContent) + '</small>' : ''));
    const skip = '<button class="btn ghost" type="button" data-skip>' + (opt ? 'Skip' : 'Skip for now') + '</button>';
    if (kind === 'choice') {
      const choices = JSON.parse(q.dataset.choices || '[]');
      ctl.innerHTML = '<div class="chips">' + choices.map((c) => '<button type="button" data-c="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div><div class="row">' + skip + '</div>';
      ctl.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { const r = [...q.querySelectorAll('input[type=radio]')].find((x) => x.value === b.dataset.c); if (r) r.checked = true; answer(b.dataset.c); });
    } else {
      const f = field(q);
      ctl.innerHTML = (kind === 'long' ? '<textarea rows="3"></textarea>' : '<input type="text"' + (kind === 'price' ? ' inputmode="decimal"' : '') + '>') + '<div class="row">' + skip + '<button class="btn" type="button" data-next>Next</button></div>';
      const box = ctl.querySelector('input,textarea');
      box.value = f.value; box.placeholder = f.placeholder || (kind === 'price' ? 'e.g. 3500' : 'Type your answer');
      box.focus();
      const next = () => { if (!box.value.trim()) return box.focus(); f.value = box.value.trim(); answer(f.value); };
      ctl.querySelector('[data-next]').onclick = next;
      if (kind !== 'long') box.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } };
    }
    ctl.querySelector('[data-skip]').onclick = () => { bubble('me', '<i>Skipped</i>'); i++; ask(); };
  }
  // Each answer is saved straight away, so closing the page halfway loses nothing.
  const save = () => fetch(form.action, { method: 'POST', body: new URLSearchParams(new FormData(form)) }).catch(() => {});
  function answer(v) { bubble('me', esc(v)); ctl.innerHTML = ''; save(); i++; ask(); }
  say(document.querySelector('[data-intro]').innerHTML, 300).then(ask);
})();
</script></body></html>`;
}

/** After sending: what was received and what changed on the site. */
export function intakeDonePage({ siteName, brand, changed, count, action }) {
  const b = /^#[0-9a-f]{6}$/i.test(brand || '') ? brand : '#b8892f';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Thank you · ${esc(siteName)}</title><style>:root{--b:${b}}${CSS}</style></head><body><main>
<header><div class="av" aria-hidden="true">✓</div><div><b>Thank you!</b><span>${esc(siteName)}</span></div></header>
<div class="q"><p>We received ${count} answer${count === 1 ? '' : 's'}.</p>${changed.length ? `<p>Updated on your website:</p><ul>${changed.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
<p class="ctx">Your web designer sees everything you sent and will finish the rest. You can open this link again any time to change an answer.</p></div>
<a class="btn ghost" href="${esc(action)}">Change an answer</a></main></body></html>`;
}
