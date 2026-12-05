// Online ordering for a client's website: the order form on the published page (plain HTML, no JavaScript), the order
// endpoint, the thank-you page with payment instructions, and the owner's order list.
//
// Payment is by bank transfer or cash: the customer gets the owner's payment details and a reference, and the owner
// marks the order paid when the money arrives. No card details ever pass through this code.
import crypto from 'node:crypto';
import { esc, waDigits } from './html.js';
import { iconFor } from './icons.js';

const text = (v, n) => String(v ?? '').trim().slice(0, n);
const num = (v) => {
  const n = Number(String(v ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
};

export const ORDER_STATUSES = [
  ['new', 'New'], ['awaiting_payment', 'Waiting for payment'], ['paid', 'Paid'], ['ready', 'Ready'], ['completed', 'Collected / delivered'], ['cancelled', 'Cancelled'],
];
const STATUS_KEYS = new Set(ORDER_STATUSES.map(([k]) => k));
export const validStatus = (s) => STATUS_KEYS.has(s);

/** The owner's order settings, cleaned. Prices are numbers in the shop's currency. */
export function cleanOrdering(o = {}) {
  const items = (Array.isArray(o?.items) ? o.items : []).map((it) => {
    if (!it || !text(it.name, 80)) return null;
    const id = /^[a-z0-9]{4,12}$/.test(String(it.id || '')) ? String(it.id) : crypto.randomBytes(4).toString('hex');
    return { id, name: text(it.name, 80), price: num(it.price), desc: text(it.desc, 200), soldOut: !!it.soldOut };
  }).filter(Boolean).slice(0, 30);
  const p = o?.payment || {};
  return {
    enabled: !!o?.enabled,
    heading: text(o?.heading, 80) || 'Place your order',
    intro: text(o?.intro, 400),
    deadline: text(o?.deadline, 120),
    fulfilment: ['pickup', 'delivery', 'both'].includes(o?.fulfilment) ? o.fulfilment : 'pickup',
    pickupNote: text(o?.pickupNote, 200),
    deliveryNote: text(o?.deliveryNote, 200),
    currency: text(o?.currency, 6) || 'J$',
    maxPerItem: Math.min(50, Math.max(1, Math.round(num(o?.maxPerItem)) || 10)),
    items,
    payment: {
      bank: text(p.bank, 80), accountName: text(p.accountName, 80), accountNumber: text(p.accountNumber, 40), branch: text(p.branch, 80),
      accountType: text(p.accountType, 40), note: text(p.note, 300),
    },
  };
}

export const money = (currency, n) => `${currency}${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const orderingOn = (b) => !!(b?.ordering?.enabled && b.ordering.items?.some((i) => !i.soldOut));

// ---------------------------------------------------------------------------------------------------
// The order form section (used by the component library).
// ---------------------------------------------------------------------------------------------------
export const ORDER_CSS = `
.order{background:color-mix(in srgb,var(--brand) 7%,var(--bg))}
.order .badge{display:inline-block;background:var(--brand);color:#fff;font-weight:700;font-size:.85rem;padding:.35rem .8rem;border-radius:999px;margin-bottom:1rem}
.oform{display:grid;grid-template-columns:1.25fr 1fr;gap:1.5rem;align-items:start}
.menu{display:grid;gap:.75rem}
.mi{display:grid;grid-template-columns:1fr auto;gap:.15rem 1rem;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:1rem 1.1rem;transition:border-color .2s}
.mi:focus-within{border-color:var(--brand)}
.mi h3{font-size:1.1rem;font-family:var(--body);font-weight:700;display:flex;align-items:center;gap:.55rem}.mi .mic{display:grid;place-items:center;flex:none;width:2.1rem;height:2.1rem;border-radius:.7rem;background:color-mix(in srgb,var(--brand) 14%,#fff);color:var(--brand)}.mi .mic svg{width:1.15rem;height:1.15rem}.mi p{color:var(--muted);font-size:.92rem}.mi .price{font-weight:800;color:var(--brand)}
.mi .qty{grid-row:1/4;grid-column:2;display:grid;justify-items:center;gap:.2rem;font-size:.75rem;color:var(--muted);font-weight:600}
.mi .qty input{width:4.4rem;text-align:center;font:inherit;font-size:1.1rem;font-weight:700;padding:.55rem .3rem;border:1px solid var(--line);border-radius:calc(var(--radius) * .6);background:var(--bg);color:var(--ink);min-height:44px}
.mi.out{opacity:.55}.mi.out .qty{font-size:.85rem;color:var(--ink)}
.ofields{display:grid;gap:.8rem;background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:1.4rem;position:sticky;top:5rem}
.ofields h3{font-size:1.25rem}.ofields label{display:grid;gap:.3rem;font-weight:600;font-size:.9rem}
.ofields input,.ofields textarea,.ofields select{font:inherit;padding:.75rem .9rem;border:1px solid var(--line);border-radius:calc(var(--radius) * .6);background:var(--bg);color:var(--ink);min-height:44px;width:100%}
.ofields input:focus,.ofields textarea:focus,.ofields select:focus,.mi .qty input:focus{outline:3px solid color-mix(in srgb,var(--brand) 40%,transparent);border-color:var(--brand)}
.ofields fieldset{border:0;display:flex;gap:1rem;flex-wrap:wrap}.ofields fieldset label{display:flex;align-items:center;gap:.4rem;font-weight:600}.ofields fieldset input{width:auto;min-height:0}
.ofields small{color:var(--muted);font-weight:400}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden}
@media (max-width:860px){.oform{grid-template-columns:1fr}.ofields{position:static}}`;

export function orderSection(b) {
  const o = b.ordering;
  const cur = o.currency;
  const max = o.maxPerItem;
  const items = o.items.map((it, i) => `<div class="mi${it.soldOut ? ' out' : ''}">
      <h3><span class="mic">${iconFor(it.name, i)}</span>${esc(it.name)}</h3><p class="price">${it.price ? esc(money(cur, it.price)) : 'Price on request'}</p>${it.desc ? `<p>${esc(it.desc)}</p>` : ''}
      ${it.soldOut ? '<span class="qty">Sold out</span>' : `<label class="qty">How many<input type="number" name="q_${it.id}" min="0" max="${max}" value="0" inputmode="numeric" aria-label="How many ${esc(it.name)}"></label>`}
    </div>`).join('\n');
  const both = o.fulfilment === 'both';
  const how = both
    ? `<fieldset><legend class="sr">Pickup or delivery</legend><label><input type="radio" name="fulfilment" value="pickup" checked> Pickup</label><label><input type="radio" name="fulfilment" value="delivery"> Delivery</label></fieldset>`
    : `<input type="hidden" name="fulfilment" value="${o.fulfilment}">`;
  const notes = [o.fulfilment !== 'delivery' && o.pickupNote && `Pickup: ${o.pickupNote}`, o.fulfilment !== 'pickup' && o.deliveryNote && `Delivery: ${o.deliveryNote}`].filter(Boolean);
  return `<section id="order" class="order"><div class="wrap">
    <div class="head rv">${o.deadline ? `<span class="badge">${esc(o.deadline)}</span>` : ''}<h2>${esc(o.heading)}</h2>${o.intro ? `<p>${esc(o.intro)}</p>` : ''}</div>
    <form class="oform" method="post" action="order">
      <div class="menu">${items}</div>
      <div class="ofields">
        <h3>Your details</h3>
        <label>Your name<input name="name" autocomplete="name" required maxlength="80"></label>
        <label>Phone / WhatsApp<input name="phone" type="tel" autocomplete="tel" required maxlength="40"></label>
        <label>Email <small>(optional)</small><input name="email" type="email" autocomplete="email" maxlength="120"></label>
        ${how}
        ${o.fulfilment !== 'pickup' ? '<label>Delivery address <small>(for delivery)</small><textarea name="address" rows="2" maxlength="300" autocomplete="street-address"></textarea></label>' : ''}
        <label>When do you need it?<input name="wanted" maxlength="80" placeholder="e.g. Saturday 20 December, morning"></label>
        <label>Anything else? <small>(message on the cake, allergies…)</small><textarea name="notes" rows="3" maxlength="600"></textarea></label>
        <label class="hp" aria-hidden="true">Leave empty<input name="website" tabindex="-1" autocomplete="off"></label>
        ${notes.map((n) => `<small>${esc(n)}</small>`).join('')}
        <button class="btn btn-primary" type="submit">Place order</button>
        <small>After you order you'll get a reference and the payment details. Your order is confirmed once payment is received.</small>
      </div>
    </form></div></section>`;
}

// ---------------------------------------------------------------------------------------------------
// Taking an order.
// ---------------------------------------------------------------------------------------------------
/** Read a submitted form against the owner's current menu. Prices always come from the settings, never the form. */
export function readOrder(o, body) {
  const f = body || {};
  if (text(f.website, 10)) return { spam: true };
  const lines = [];
  for (const it of o.items) {
    const n = Math.floor(Number(f[`q_${it.id}`]) || 0);
    if (n <= 0) continue;
    if (it.soldOut) return { error: `${it.name} is sold out. Please remove it and try again.` };
    if (n > o.maxPerItem) return { error: `You can order up to ${o.maxPerItem} of ${it.name} online. For bigger orders, message us.` };
    lines.push({ id: it.id, name: it.name, qty: n, price: it.price });
  }
  if (!lines.length) return { error: 'Choose at least one item (set "How many" to 1 or more).' };
  const name = text(f.name, 80);
  const phone = text(f.phone, 40);
  if (!name) return { error: 'Please enter your name.' };
  if (!/\d{7,}/.test(phone.replace(/\D/g, ''))) return { error: 'Please enter a phone or WhatsApp number we can reach you on.' };
  const fulfilment = o.fulfilment === 'both' ? (f.fulfilment === 'delivery' ? 'delivery' : 'pickup') : o.fulfilment;
  const address = text(f.address, 300);
  if (fulfilment === 'delivery' && !address) return { error: 'Please add a delivery address.' };
  const total = Math.round(lines.reduce((s, l) => s + l.qty * l.price, 0) * 100) / 100;
  return { order: { name, phone, email: text(f.email, 120), fulfilment, address, wanted: text(f.wanted, 80), notes: text(f.notes, 600), lines, total } };
}

export const newRef = (name) => {
  const letters = String(name || 'Order').replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 3).toUpperCase() || 'OR';
  return `${letters}-${crypto.randomInt(1000, 9999)}`;
};

function page(title, brand, inner) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)}</title><style>
:root{--b:${/^#[0-9a-f]{6}$/i.test(brand) ? brand : '#2563eb'}}*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#f7f6f2;color:#15171c;line-height:1.55}
main{max-width:36rem;margin:0 auto;padding:2.5rem 1.2rem 4rem}.card{background:#fff;border:1px solid #e7e3da;border-radius:18px;padding:1.5rem;margin-top:1.2rem}
h1{font-size:1.9rem;line-height:1.15;margin:.4rem 0}.ref{display:inline-block;background:var(--b);color:#fff;font-weight:800;letter-spacing:.06em;padding:.35rem .8rem;border-radius:999px}
table{width:100%;border-collapse:collapse}td{padding:.45rem 0;border-bottom:1px solid #eee;vertical-align:top}td:last-child{text-align:right;white-space:nowrap}tr.t td{font-weight:800;border:0;font-size:1.1rem}
dl{display:grid;grid-template-columns:auto 1fr;gap:.35rem 1rem;margin:0}dt{color:#666}dd{margin:0;font-weight:700;overflow-wrap:anywhere}
.btn{display:block;text-align:center;background:var(--b);color:#fff;text-decoration:none;font-weight:700;padding:.9rem 1rem;border-radius:12px;margin-top:1rem}.btn.ghost{background:none;color:#15171c;border:2px solid #15171c}
.muted{color:#5d6270;font-size:.95rem}.err{border-color:#e7a1a1;background:#fff6f6}</style></head><body><main>${inner}</main></body></html>`;
}

export function errorPage(siteName, brand, message, homeHref = '/') {
  return page(`Order not sent · ${siteName}`, brand, `<p class="muted">${esc(siteName)}</p><h1>Your order wasn’t sent</h1><div class="card err"><p>${esc(message)}</p></div>
<a class="btn" href="${esc(homeHref)}#order" onclick="history.back();return false">Go back and fix it</a>`);
}

/** The page a customer sees after ordering: reference, what they ordered, and how to pay. */
export function thankYouPage({ siteName, brand, o, order, ref, whatsapp, homeHref }) {
  const cur = o.currency;
  const rows = order.lines.map((l) => `<tr><td>${l.qty} × ${esc(l.name)}</td><td>${l.price ? esc(money(cur, l.qty * l.price)) : 'to confirm'}</td></tr>`).join('');
  const p = o.payment;
  const bank = p.accountNumber
    ? `<dl>${[['Bank', p.bank], ['Account name', p.accountName], ['Account number', p.accountNumber], ['Account type', p.accountType], ['Branch', p.branch], ['Reference', ref]].filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
    : `<p>We’ll send you the payment details on WhatsApp.</p>`;
  const wa = waDigits(whatsapp);
  // Items without a set price ("price on request") mean the owner confirms the total, so never show a made-up figure.
  const unpriced = order.lines.some((l) => !l.price);
  const total = unpriced ? (order.total ? `${money(cur, order.total)} + items to confirm` : 'We’ll confirm the price') : money(cur, order.total);
  const msg = unpriced ? `Hi ${siteName}, I just placed order ${ref}. Please confirm the total.` : `Hi ${siteName}, I just placed order ${ref} (${money(cur, order.total)}).`;
  return page(`Order ${ref} · ${siteName}`, brand, `<p class="muted">${esc(siteName)}</p>
<h1>Thank you, ${esc(order.name.split(' ')[0])}! Your order is in.</h1>
<p>Your reference is <span class="ref">${esc(ref)}</span> Keep it for payment and pickup.</p>
<div class="card"><table>${rows}<tr class="t"><td>Total</td><td>${esc(total)}</td></tr></table>
<p class="muted">${order.fulfilment === 'delivery' ? `Delivery to: ${esc(order.address)}` : 'Pickup'}${order.wanted ? ` · Wanted: ${esc(order.wanted)}` : ''}</p></div>
<div class="card"><h2 style="margin:0 0 .6rem;font-size:1.2rem">How to pay</h2>${bank}
${p.note ? `<p class="muted">${esc(p.note)}</p>` : ''}<p class="muted">Use <b>${esc(ref)}</b> as the reference. Your order is confirmed once payment is received.</p></div>
${wa ? (unpriced
    ? `<a class="btn" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}">Confirm my order on WhatsApp</a>`
    : `<a class="btn" href="https://wa.me/${wa}?text=${encodeURIComponent(msg + ' Here is my proof of payment:')}">Send proof of payment on WhatsApp</a>`) : ''}
<a class="btn ghost" href="${esc(homeHref)}">Back to the website</a>`);
}
