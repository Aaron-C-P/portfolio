// Line icons for service cards and menu items, picked from the words in a title. Inline SVG: no font, no request,
// and they take the brand colour through currentColor.

const P = {
  cake: '<path d="M4 21h16M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M5 16.5c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 5 0"/><path d="M12 12V8"/><path d="M12 5.6c.9-.9.9-1.8 0-2.6-.9.8-.9 1.7 0 2.6z"/>',
  cupcake: '<path d="M6 12h12l-1.6 8.2a1 1 0 0 1-1 .8H8.6a1 1 0 0 1-1-.8z"/><path d="M6 12a3 3 0 0 1 1-5.8 5 5 0 0 1 10 0 3 3 0 0 1 1 5.8"/><path d="M10 12l.5 9M14 12l-.5 9"/>',
  slice: '<path d="M3 18 20 9v9z"/><path d="M3 14.5 20 6v3"/><circle cx="15.5" cy="6.2" r="1.4"/>',
  bread: '<path d="M5 11a4 4 0 0 1 2-7.5h10A4 4 0 0 1 19 11v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M9 8l1.5 2M13 7l1.5 2"/>',
  jar: '<path d="M8 3h8v3H8z"/><path d="M7 6h10a1 1 0 0 1 1 1v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7a1 1 0 0 1 1-1z"/><path d="M6 11h12M6 15h12"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12"/><path d="M12 8C10 4 6 4 6 6.5S9 8 12 8c3 0 6-.5 6-1.5S14 4 12 8z"/>',
  truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  cup: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1 20 20M8.1 15.9 20 4"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8M8 13h5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  shirt: '<path d="M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
  laptop: '<rect x="4" y="5" width="16" height="11" rx="1"/><path d="M2 19h20"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
};

const RULES = [
  [/cheese ?cake|slice|tart|pie/i, 'slice'],
  [/cupcake|pastr|muffin|cookie|brownie|donut|doughnut/i, 'cupcake'],
  [/bread|loaf|bun\b|buns|roll/i, 'bread'],
  [/jar|jam|preserve|sauce/i, 'jar'],
  [/gift|celebrat|party|occasion|custom|wedding|event cater/i, 'gift'],
  [/cake|dessert|bak|birthday/i, 'cake'],
  [/deliver|courier|ship|pickup|pick-up/i, 'truck'],
  [/coffee|drink|juice|tea\b|smoothie|bar\b/i, 'cup'],
  [/hair|barber|cut|salon|nail|beauty|lash|brow/i, 'scissors'],
  [/repair|fix|plumb|electric|build|install|mainten|construct/i, 'wrench'],
  [/consult|advice|advis|support|coach|help/i, 'chat'],
  [/book|appoint|schedul|event|class|lesson/i, 'calendar'],
  [/data|report|analy|dashboard|account|tax|financ/i, 'chart'],
  [/cloth|fashion|wear|dress|shirt|apparel/i, 'shirt'],
  [/web|app\b|apps|software|tech|digital|computer|it\b/i, 'laptop'],
  [/love|care|family|health/i, 'heart'],
];
const FALLBACK = ['star', 'sparkle', 'heart'];

/** An icon name for a title, e.g. "Cheesecake loaves" → "slice". `i` picks a varied fallback. */
export const iconName = (title, i = 0) => RULES.find(([re]) => re.test(String(title || '')))?.[1] || FALLBACK[i % FALLBACK.length];

/** The SVG for a title, decorative (hidden from screen readers). */
export const iconFor = (title, i = 0) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[iconName(title, i)]}</svg>`;
