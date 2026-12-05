// Built-in website template. Used when no AI key is configured (free demo mode) and as a
// reliable fallback. Produces a complete, mobile-first one-page site from the client's brief.

export const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const COLOR_NAMES = {
  red: '#dc2626', orange: '#ea580c', yellow: '#ca8a04', gold: '#b8860b', green: '#15803d',
  teal: '#0f766e', blue: '#1d4ed8', navy: '#1e3a8a', purple: '#7c3aed', pink: '#db2777',
  black: '#111827', brown: '#92400e', maroon: '#7f1d1d',
};

export const PRESETS = [
  { re: /barber|salon|hair|nail|beauty|spa|lash|brow|makeup/i, color: '#b0306e', services: [
    ['Cuts & styling', 'Fresh, precise looks tailored to you — walk in or book ahead.'],
    ['Grooming & treatments', 'Care that keeps you looking sharp between visits.'],
    ['Special occasions', 'Weddings, graduations and big nights — we get you ready.'] ] },
  { re: /restaurant|food|cook|kitchen|cafe|café|bakery|jerk|catering|grill|bar\b|patty|juice/i, color: '#d9480f', services: [
    ['Signature dishes', 'The plates our customers come back for, made fresh every day.'],
    ['Catering & events', 'Feeding a crowd? We cater parties, office lunches and celebrations.'],
    ['Takeout & delivery', 'Call or WhatsApp your order and we’ll have it ready.'] ] },
  { re: /plumb|electric|contract|construct|repair|mechanic|garage|auto|roof|paint|clean|ac\b|hvac|weld/i, color: '#1d4ed8', services: [
    ['Repairs', 'Fast, honest fixes done right the first time.'],
    ['Installations', 'Professional installs with clean, careful work.'],
    ['Free estimates', 'Tell us what you need and get a clear quote before we start.'] ] },
  { re: /tutor|school|class|lesson|academy|teach|csec|cape|training/i, color: '#7c3aed', services: [
    ['One-to-one lessons', 'Focused sessions that move at your pace.'],
    ['Group classes', 'Learn together, stay motivated, save money.'],
    ['Exam preparation', 'Practice, past papers and strategy so you walk in confident.'] ] },
  { re: /church|ministry|worship|fellowship/i, color: '#6d28d9', services: [
    ['Sunday service', 'Come as you are and worship with us.'],
    ['Community outreach', 'Serving our neighbours with love, food and support.'],
    ['Youth ministry', 'A place for young people to grow, belong and lead.'] ] },
  { re: /tour|travel|taxi|transport|transfer|charter|excursion/i, color: '#0e9f6e', services: [
    ['Airport transfers', 'On time, comfortable and stress-free from the moment you land.'],
    ['Island tours', 'See the places worth seeing with a driver who knows the way.'],
    ['Private charters', 'Your schedule, your stops — just tell us the plan.'] ] },
  { re: /shop|store|boutique|fashion|cloth|apparel|jewel|accessor/i, color: '#be185d', services: [
    ['New arrivals', 'Fresh pieces in regularly — follow us so you don’t miss out.'],
    ['Best sellers', 'The favourites our customers keep coming back for.'],
    ['Custom orders', 'Looking for something specific? Message us and we’ll source it.'] ] },
  { re: /photo|video|media|design|studio|creative/i, color: '#0f172a', services: [
    ['Shoots', 'Portraits, events and brand content captured beautifully.'],
    ['Editing', 'Polished, professional results delivered on time.'],
    ['Packages', 'Simple packages for every budget — ask for our rates.'] ] },
  { re: /fitness|gym|trainer|yoga|workout|coach/i, color: '#ea580c', services: [
    ['Personal training', 'A plan built around your goals, with someone in your corner.'],
    ['Group sessions', 'High-energy classes that keep you coming back.'],
    ['Nutrition coaching', 'Simple, realistic eating habits that support your training.'] ] },
];
export const DEFAULT_PRESET = { color: '#0f766e', services: [
  ['What we do', 'Describe your main service here in a sentence or two.'],
  ['How we work', 'Tell customers what working with you is like.'],
  ['Why choose us', 'Share what makes your business the right choice.'] ] };

// Google Fonts families with weights each font actually has (asking for a missing weight fails the request).
export const VIBES = {
  modern: { head: 'Space Grotesk', body: 'Inter', fonts: 'family=Space+Grotesk:wght@500;700&family=Inter:wght@400;600;700', radius: '18px', weight: 700 },
  bold: { head: 'Archivo Black', body: 'Archivo', fonts: 'family=Archivo+Black&family=Archivo:wght@400;600;700', radius: '6px', weight: 400 },
  elegant: { head: 'Playfair Display', body: 'Lato', fonts: 'family=Playfair+Display:wght@600;700&family=Lato:wght@400;700', radius: '2px', weight: 600 },
  playful: { head: 'Fredoka', body: 'Nunito', fonts: 'family=Fredoka:wght@500;600&family=Nunito:wght@400;600;700', radius: '28px', weight: 600 },
  studio: { head: 'Manrope', body: 'Manrope', fonts: 'family=Manrope:wght@400;600;800', radius: '10px', weight: 800 },
  artisan: { head: 'Fraunces', body: 'Work Sans', fonts: 'family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Work+Sans:wght@400;600;700', radius: '14px', weight: 600 },
};

export function pickVibe(v) {
  const s = String(v || '').toLowerCase();
  if (/bold|loud|street|strong/.test(s)) return 'bold';
  if (/elegant|luxury|classy|premium|classic/.test(s)) return 'elegant';
  if (/fun|playful|friendly|kids|colou?rful/.test(s)) return 'playful';
  if (/studio|minimal|clean|simple/.test(s)) return 'studio';
  if (/artisan|warm|handmade|craft|rustic|natural/.test(s)) return 'artisan';
  return 'modern';
}

export function pickColor(input, fallback) {
  const s = String(input || '').trim().toLowerCase();
  if (/^#?[0-9a-f]{6}$/.test(s)) return s.startsWith('#') ? s : `#${s}`;
  for (const [name, hex] of Object.entries(COLOR_NAMES)) if (s.includes(name)) return hex;
  return fallback;
}

export function waDigits(n) {
  let d = String(n || '').replace(/\D/g, '');
  if (d.length === 7) d = '1876' + d; // local Jamaican number
  if (d.length === 10 && d.startsWith('876')) d = '1' + d;
  return d;
}

// The page itself is drawn by the component library (library.js); this stays the entry point everything else imports.
export { templateSite } from './library.js';

// Branded placeholder image (served at /_ph/WxH/label?c=hex on every host).
export function placeholderSvg(size, label, color) {
  const m = String(size).match(/^(\d{2,4})x(\d{2,4})$/);
  const w = m ? Math.min(2400, +m[1]) : 800;
  const h = m ? Math.min(2400, +m[2]) : 600;
  const hex = /^[0-9a-f]{6}$/i.test(color || '') ? color : '64748b';
  const text = esc(String(label || 'photo').replace(/\.svg$/, '').replace(/[-_]+/g, ' ').slice(0, 40));
  const s = Math.max(12, Math.round(Math.min(w, h) / 18));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#${hex}" stop-opacity=".95"/><stop offset="1" stop-color="#${hex}" stop-opacity=".55"/></linearGradient>
<radialGradient id="r" cx=".8" cy=".2" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<rect width="100%" height="100%" fill="#1b1d24"/><rect width="100%" height="100%" fill="url(#g)"/><rect width="100%" height="100%" fill="url(#r)"/>
<g transform="translate(${w / 2} ${h / 2 - s})" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="${Math.max(2, s / 8)}" stroke-linejoin="round">
<rect x="${-s * 1.3}" y="${-s * 0.9}" width="${s * 2.6}" height="${s * 1.9}" rx="${s * 0.3}"/><circle r="${s * 0.55}" cy="${s * 0.05}"/><path d="M${-s * 0.5} ${-s * 0.9} l${s * 0.2} ${-s * 0.35} h${s * 0.6} l${s * 0.2} ${s * 0.35}"/></g>
<text x="50%" y="${h / 2 + s * 1.6}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${s}" font-weight="600" fill="#fff" fill-opacity=".9">${text}</text>
</svg>`;
}
