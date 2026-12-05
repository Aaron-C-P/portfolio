// The business brief: one place that knows what we collect about a business, cleans it, and spots what is still missing.
// The same shape comes from the manual form, from the uploaded business document, and from the AI follow-up questions.

import { cleanOrdering } from './shop.js';

const text = (v, n) => String(v ?? '').trim().slice(0, n);
const list = (v, max, fn) => (Array.isArray(v) ? v : []).map(fn).filter(Boolean).slice(0, max);
const assetUrl = (v) => {
  const s = String(v || '').trim();
  return /^(\/(?:preview|s|_ph)\/[\w./?=&%-]+|assets\/[\w.-]+)$/i.test(s) ? s.slice(0, 300) : '';
};

export function cleanBrief(b = {}) {
  const t = (k, n = 300) => text(b[k], n);
  return {
    name: t('name', 80), type: t('type', 80), description: t('description', 1500),
    location: t('location', 160), phone: t('phone', 40), whatsapp: t('whatsapp', 40),
    email: t('email', 120), instagram: t('instagram', 60), hours: t('hours', 200),
    vibe: t('vibe', 40), color: t('color', 40), extra: t('extra', 1000),
    tagline: t('tagline', 120), audience: t('audience', 300), goals: t('goals', 300), cta: t('cta', 40),
    about: t('about', 1200), facebook: t('facebook', 120), tiktok: t('tiktok', 80), linkedin: t('linkedin', 120), website: t('website', 160),
    logo: assetUrl(b.logo),
    images: list(b.images, 8, assetUrl),
    services: list(b.services, 8, (s) => (s?.title || typeof s === 'string') && { title: text(s.title ?? s, 80), desc: text(s.desc, 240) }),
    products: list(b.products, 8, (s) => s?.name && { name: text(s.name, 80), price: text(s.price, 40), desc: text(s.desc, 200) }),
    pricing: list(b.pricing, 8, (s) => s?.name && { name: text(s.name, 80), price: text(s.price, 40), desc: text(s.desc, 240) }),
    faqs: list(b.faqs, 8, (s) => s?.q && s?.a && { q: text(s.q, 160), a: text(s.a, 500) }),
    testimonials: list(b.testimonials, 6, (s) => s?.quote && { quote: text(s.quote, 300), by: text(s.by, 80) }),
    ...(b.ordering ? { ordering: cleanOrdering(b.ordering) } : {}),
  };
}

const labelled = (b) => [
  ['Business name', b.name], ['Type of business', b.type], ['What they do / description', b.description],
  ['Tagline', b.tagline], ['Target customers', b.audience], ['Marketing goals', b.goals], ['Main call to action', b.cta],
  ['Location / address', b.location], ['Phone', b.phone], ['WhatsApp', b.whatsapp], ['Email', b.email],
  ['Instagram', b.instagram], ['Facebook', b.facebook], ['TikTok', b.tiktok], ['LinkedIn', b.linkedin], ['Website', b.website],
  ['Opening hours', b.hours], ['Style / vibe', b.vibe], ['Brand color', b.color], ['About', b.about],
  ['Services', (b.services || []).map((s) => `${s.title}${s.desc ? ` — ${s.desc}` : ''}`).join('; ')],
  ['Products', (b.products || []).map((s) => `${s.name}${s.price ? ` (${s.price})` : ''}`).join('; ')],
  ['Pricing', (b.pricing || []).map((s) => `${s.name}: ${s.price}`).join('; ')],
  ['FAQs', (b.faqs || []).map((s) => s.q).join(' | ')],
  ['Anything else', b.extra],
];

/** The brief as plain text for the AI. Only what the owner actually supplied, so nothing is invented around gaps. */
export const briefToText = (b) =>
  labelled(b).filter(([, v]) => v && String(v).trim()).map(([k, v]) => `${k}: ${String(v).trim()}`).join('\n');

/**
 * The research agent's gap check. Returns follow-up questions for details that matter and are missing,
 * most important first. The site is never padded with invented answers: gaps become questions.
 */
export function missingInfo(b) {
  const q = [];
  const add = (key, question, why) => q.push({ key, question, why });
  if (!b.name) add('name', 'What is the name of your business?', 'It is the headline of your site.');
  if (!b.type) add('type', 'What kind of business is it (for example barber shop, accountant, clothing store)?', 'It decides which layout and sections suit you.');
  if (!b.phone && !b.whatsapp && !b.email) add('contact', 'How should customers reach you: phone, WhatsApp or email?', 'Without one, the call-to-action buttons have nowhere to go.');
  if (!b.description || b.description.length < 40) add('description', 'In two or three sentences, what do you offer and who is it for?', 'It is used for your opening line and for search engines.');
  if (!(b.services || []).length) add('services', 'What are your three main services or products?', 'Otherwise the site uses generic wording for your industry.');
  if (!b.location) add('location', 'Where are you based, or do you serve customers online?', 'Local customers look for this first.');
  if (!b.hours && /restaurant|cafe|salon|barber|shop|store|clinic|gym/i.test(`${b.type} ${b.description}`)) add('hours', 'What are your opening hours?', 'Customers want to know when you are open.');
  if (!(b.testimonials || []).length) add('testimonials', 'Do you have a customer review we can show? (Optional)', 'Real reviews build trust. We will not make any up.');
  if (!(b.images || []).length && !b.logo) add('images', 'Can you upload a logo or a few photos? (Optional)', 'Until then the site shows clearly marked placeholder pictures.');
  return q;
}
