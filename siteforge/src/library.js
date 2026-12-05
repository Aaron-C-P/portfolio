// The reusable design library. Every website is assembled from tested components (hero, slideshow, services,
// pricing, gallery, testimonials, FAQ, contact form, footer…) plus a shared CSS and animation kit, so the AI never
// has to write a page from scratch. It decides and writes words; this file draws them.
//
// Rules the components follow:
//  - No JavaScript. Slideshows, reveals, parallax and the mobile menu are pure CSS, so they run anywhere
//    (including the sandboxed preview) and cost nothing to load. Scroll animations use `animation-timeline`
//    where supported and simply show the content everywhere else. `prefers-reduced-motion` switches all motion off.
//  - Nothing is invented. A section for testimonials, pricing, FAQ or products only appears when the owner supplied them.
//    Pictures the owner has not uploaded are clearly marked placeholders.
//  - Every layout is mobile-first and tables turn into stacked cards on phones.
import { esc, pickVibe, pickColor, waDigits, PRESETS, DEFAULT_PRESET, VIBES } from './templates.js';
import { orderingOn, orderSection, ORDER_CSS } from './shop.js';
import { iconFor } from './icons.js';

// ---------------------------------------------------------------------------------------------------
// Industry profiles: the design agent picks one from the brief, which decides hero style, section order and wording.
// ---------------------------------------------------------------------------------------------------
const PROFILES = [
  { key: 'food', re: /restaurant|food|cook|kitchen|cafe|café|bakery|jerk|catering|grill|patty|juice|pizza|coffee|bar\b|cake/i, label: 'Food & drink',
    hero: 'slideshow', cta: 'Order now', services: ['From our kitchen', 'What we are known for.'],
    order: ['hero', 'trust', 'services', 'products', 'gallery', 'about', 'testimonials', 'faq', 'cta', 'contact'] },
  { key: 'beauty', re: /barber|salon|hair|nail|beauty|spa|lash|brow|makeup|tattoo/i, label: 'Beauty & grooming',
    hero: 'slideshow', cta: 'Book now', services: ['Our services', 'Pick what you need and book ahead.'],
    order: ['hero', 'trust', 'services', 'pricing', 'gallery', 'testimonials', 'about', 'faq', 'cta', 'contact'] },
  { key: 'trades', re: /plumb|electric|contract|construct|repair|mechanic|garage|auto|roof|paint|clean|ac\b|hvac|weld|landscap|carpent/i, label: 'Trades & repairs',
    hero: 'split', cta: 'Get a free quote', services: ['What we fix and build', 'Clear quotes before any work starts.'],
    order: ['hero', 'trust', 'services', 'about', 'pricing', 'gallery', 'testimonials', 'faq', 'cta', 'contact'] },
  { key: 'professional', re: /consult|account|law|attorney|legal|financ|insur|advis|agency|marketing|real estate|realtor|architect|audit|bookkeep|recruit/i, label: 'Professional services',
    hero: 'centered', cta: 'Book a consultation', services: ['How we help', 'Practical advice, clearly explained.'],
    order: ['hero', 'trust', 'services', 'about', 'testimonials', 'pricing', 'faq', 'cta', 'contact'] },
  { key: 'retail', re: /shop|store|boutique|fashion|cloth|apparel|jewel|accessor|shoe|wear|gift|florist/i, label: 'Retail & fashion',
    hero: 'slideshow', cta: 'Shop now', services: ['Shop by category', 'Find your next favourite piece.'],
    order: ['hero', 'trust', 'products', 'services', 'gallery', 'about', 'testimonials', 'faq', 'cta', 'contact'] },
  { key: 'tech', re: /software|tech|app\b|saas|it support|developer|web design|digital|cyber|data|cloud|computer|network/i, label: 'Technology',
    hero: 'dark', cta: 'Get started', services: ['What we build', 'Modern tools for real problems.'],
    order: ['hero', 'trust', 'services', 'pricing', 'about', 'testimonials', 'faq', 'cta', 'contact'] },
  { key: 'learning', re: /tutor|school|class|lesson|academy|teach|csec|cape|training|coach|fitness|gym|yoga|trainer/i, label: 'Learning & fitness',
    hero: 'split', cta: 'Join us', services: ['Programmes', 'Find the right fit for your goals.'],
    order: ['hero', 'trust', 'services', 'pricing', 'about', 'testimonials', 'faq', 'cta', 'contact'] },
];
const FALLBACK_PROFILE = { key: 'general', label: 'Local business', hero: 'split', cta: 'Get in touch', services: ['What we offer', 'Everything you need, done properly.'],
  order: ['hero', 'trust', 'services', 'about', 'gallery', 'products', 'pricing', 'testimonials', 'faq', 'cta', 'contact'] };

export const profileFor = (b) => PROFILES.find((p) => p.re.test(`${b.type || ''} ${b.name || ''} ${b.description || ''}`)) || FALLBACK_PROFILE;

/** The design agent's decision: which components, in which order, with which hero. Pure, so it can be logged and tested. */
export function designSpec(brief) {
  const b = brief || {};
  const profile = profileFor(b);
  const has = {
    hero: true, trust: true, services: true, about: true, gallery: true, cta: true, contact: true,
    products: (b.products || []).length > 0, pricing: (b.pricing || []).length > 0,
    testimonials: (b.testimonials || []).length > 0, faq: (b.faqs || []).length > 0,
  };
  const images = (b.images || []).length;
  const sections = profile.order.filter((s) => has[s]);
  if (orderingOn(b)) sections.splice(sections.indexOf('trust') + 1 || 1, 0, 'order'); // ordering open: the form sits near the top
  let hero = profile.hero;
  if (hero === 'slideshow' && images === 1) hero = 'split'; // one photo is a portrait, not a slideshow
  return { profile: profile.key, label: profile.label, hero, sections, vibe: pickVibe(b.vibe), slides: hero === 'slideshow' ? Math.min(4, Math.max(images, 3)) : 0, cta: b.cta || (orderingOn(b) ? 'Order now' : profile.cta) };
}

// ---------------------------------------------------------------------------------------------------
// CSS kit. Base + animation kit always; each component adds its own block only when used.
// ---------------------------------------------------------------------------------------------------
const BASE_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth;overflow-x:clip}
body{font-family:var(--body);color:var(--ink);background:var(--bg);line-height:1.6;font-size:1.0625rem;overflow-x:clip;-webkit-text-size-adjust:100%}
img{max-width:100%;display:block}a{color:inherit}
:focus-visible{outline:3px solid var(--brand);outline-offset:3px}
.wrap{width:min(1120px,92%);margin:0 auto}
h1,h2,h3{font-family:var(--head);font-weight:var(--hw);line-height:1.1;letter-spacing:-.01em;overflow-wrap:anywhere}
section{padding:clamp(3rem,7vw,5rem) 0;scroll-margin-top:4.5rem}
.head{max-width:40rem;margin-bottom:2.2rem}.head h2{font-size:clamp(1.9rem,4vw,2.8rem);margin-bottom:.6rem}.head p{color:var(--muted)}
.eyebrow{display:inline-block;font-size:.78rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--brand);margin-bottom:.9rem}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;padding:.85rem 1.4rem;border-radius:var(--radius);font-weight:700;text-decoration:none;font-size:1rem;position:relative;overflow:hidden;transition:transform .2s,box-shadow .2s;border:0;cursor:pointer;font-family:inherit;min-height:44px}
.btn:hover{transform:translateY(-2px)}.btn:active{transform:translateY(0) scale(.98)}
.btn-primary{background:var(--brand);color:#fff;box-shadow:0 10px 24px -10px var(--brand)}
.btn-primary::after{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.35) 50%,transparent 70%);transform:translateX(-120%)}
.btn-primary:hover::after{transform:translateX(120%);transition:transform .7s}
.btn-ghost{border:2px solid currentColor;background:transparent;color:var(--ink)}
.nav{position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.nav .wrap{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.8rem 0}
.logo{font-family:var(--head);font-weight:var(--hw);font-size:1.25rem;text-decoration:none;display:flex;align-items:center;gap:.55rem}
.logo i{width:.75rem;height:.75rem;border-radius:50%;background:var(--brand);display:inline-block}.logo img{height:2.2rem;width:auto;border-radius:6px}
.links{display:flex;gap:1.4rem;font-size:.95rem}.links a{text-decoration:none;color:var(--muted);position:relative}
.links a::after{content:"";position:absolute;left:0;right:0;bottom:-4px;height:2px;background:var(--brand);transform:scaleX(0);transition:transform .25s;transform-origin:left}
.links a:hover{color:var(--ink)}.links a:hover::after{transform:scaleX(1)}
.nav .btn{padding:.5rem 1rem;font-size:.9rem;min-height:40px}
.nvt{position:absolute;opacity:0;pointer-events:none}.burger{display:none;width:44px;height:44px;border-radius:12px;border:1px solid var(--line);cursor:pointer;align-items:center;justify-content:center}
.burger span,.burger span::before,.burger span::after{display:block;width:18px;height:2px;background:var(--ink);border-radius:2px;transition:transform .25s,opacity .25s;position:relative}
.burger span::before,.burger span::after{content:"";position:absolute;left:0}.burger span::before{top:-6px}.burger span::after{top:6px}
.nvt:checked~.burger span{background:transparent}.nvt:checked~.burger span::before{transform:translateY(6px) rotate(45deg)}.nvt:checked~.burger span::after{transform:translateY(-6px) rotate(-45deg)}
.ctas{display:flex;flex-wrap:wrap;gap:.8rem}
footer{padding:2.2rem 0 3rem;color:var(--muted);font-size:.9rem;border-top:1px solid var(--line)}
footer .wrap{display:flex;justify-content:space-between;flex-wrap:wrap;gap:1rem;align-items:center}
.social{display:flex;gap:.9rem;flex-wrap:wrap}.social a{text-decoration:none;font-weight:600}.social a:hover{color:var(--brand)}
.tablewrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
`;

// Animation kit: all CSS. Entrance on load (.rise), on scroll (.rv, .rvimg, .px) and hover micro-interactions.
const MOTION_CSS = `
@keyframes rise{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}
@keyframes drift{0%,100%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(4%,6%,0) scale(1.12)}}
@keyframes kb1{from{transform:scale(1.02) translate(0,0)}to{transform:scale(1.16) translate(-2%,-2%)}}
@keyframes kb2{from{transform:scale(1.16) translate(2%,1%)}to{transform:scale(1.02) translate(0,0)}}
@keyframes rv{from{opacity:0;transform:translateY(34px)}to{opacity:1;transform:none}}
@keyframes rvimg{from{clip-path:inset(0 0 100% 0);transform:scale(1.08)}to{clip-path:inset(0);transform:none}}
@keyframes px{from{transform:translateY(-7%) scale(1.14)}to{transform:translateY(7%) scale(1.14)}}
@keyframes bar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.rise{animation:rise .9s cubic-bezier(.2,.7,.2,1) both;animation-delay:calc(var(--d,0) * 120ms)}
.hov{transition:transform .3s,box-shadow .3s,border-color .3s}.hov:hover{transform:translateY(-6px);box-shadow:0 22px 40px -24px rgba(0,0,0,.35);border-color:var(--brand)}
@supports (animation-timeline:view()){
  .rv{animation:rv linear both;animation-timeline:view();animation-range:entry 0% entry 45%}
  .rvimg{animation:rvimg linear both;animation-timeline:view();animation-range:entry 0% entry 60%}
  .px img{animation:px linear both;animation-timeline:view()}
  .progress{position:fixed;left:0;top:0;height:3px;width:100%;background:var(--brand);transform-origin:left;z-index:30;animation:bar linear both;animation-timeline:scroll(root)}
}
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
  .slide:first-child{opacity:1!important}.progress{display:none}
}
`;

const COMPONENT_CSS = {
  heroSlideshow: `
.hero{position:relative;min-height:min(86vh,720px);display:grid;align-items:end;color:#fff;overflow:hidden;background:var(--brand);isolation:isolate}
.slides{position:absolute;inset:0;z-index:-2}.slide{position:absolute;inset:0;opacity:0;overflow:hidden}
.slide img{width:100%;height:100%;object-fit:cover;animation:kb1 12s ease-in-out infinite alternate}.slide:nth-child(even) img{animation-name:kb2}
.hero::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(10,12,18,.25),rgba(10,12,18,.78))}
.hero .wrap{padding:6rem 0 3.5rem}.hero .eyebrow{color:#fff;opacity:.9}
.hero h1{font-size:clamp(2.6rem,7vw,5rem);margin-bottom:1rem;max-width:14ch}.hero p{font-size:1.15rem;max-width:36rem;margin-bottom:1.8rem;opacity:.92}
.hero .btn-ghost{color:#fff}.hero .btn-primary{background:#fff;color:var(--ink);box-shadow:none}
.dots{position:absolute;right:4%;bottom:1.4rem;display:flex;gap:.4rem}.dots i{width:.5rem;height:.5rem;border-radius:50%;background:#fff;opacity:.5}`,
  heroSplit: `
.hero{padding:clamp(2.5rem,6vw,4.5rem) 0 3.5rem;position:relative;overflow:hidden;isolation:isolate}
.hero::before{content:"";position:absolute;inset:-40% -20% auto auto;width:60vw;height:60vw;background:radial-gradient(circle,color-mix(in srgb,var(--brand) 24%,transparent),transparent 65%);z-index:-1;animation:drift 18s ease-in-out infinite}
.hero .wrap{display:grid;grid-template-columns:1.1fr .9fr;gap:3rem;align-items:center}
.hero h1{font-size:clamp(2.5rem,6vw,4.4rem);margin-bottom:1.1rem}.hero p{font-size:1.15rem;color:var(--muted);max-width:34rem;margin-bottom:1.8rem}
.hero-img{border-radius:calc(var(--radius) * 1.6);overflow:hidden;box-shadow:0 30px 60px -30px rgba(0,0,0,.45);aspect-ratio:4/5;background:var(--line)}
.hero-img img{width:100%;height:100%;object-fit:cover}`,
  heroCentered: `
.hero{padding:clamp(3.5rem,9vw,7rem) 0 clamp(3rem,6vw,5rem);text-align:center;position:relative;overflow:hidden;isolation:isolate}
.hero::before,.hero::after{content:"";position:absolute;width:46vw;height:46vw;border-radius:50%;filter:blur(40px);z-index:-1;animation:drift 20s ease-in-out infinite}
.hero::before{background:color-mix(in srgb,var(--brand) 22%,transparent);left:-12%;top:-30%}.hero::after{background:color-mix(in srgb,var(--brand) 12%,#f5b400);right:-12%;bottom:-40%;animation-delay:-8s}
.hero h1{font-size:clamp(2.6rem,7vw,5rem);max-width:16ch;margin:0 auto 1.1rem}.hero p{font-size:1.2rem;color:var(--muted);max-width:38rem;margin:0 auto 2rem}.hero .ctas{justify-content:center}`,
  heroDark: `
.hero{padding:clamp(3.5rem,9vw,7rem) 0;background:#0c0e14;color:#fff;position:relative;overflow:hidden;isolation:isolate;text-align:center}
.hero::before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(60% 50% at 50% 0%,color-mix(in srgb,var(--brand) 55%,transparent),transparent 70%),linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:auto,48px 48px,48px 48px;animation:drift 22s ease-in-out infinite}
.hero h1{font-size:clamp(2.6rem,7vw,5rem);max-width:16ch;margin:0 auto 1.1rem}.hero p{font-size:1.2rem;color:#b9bdca;max-width:38rem;margin:0 auto 2rem}.hero .ctas{justify-content:center}
.hero .btn-ghost{color:#fff}.hero .eyebrow{color:#fff;opacity:.8}`,
  trust: `
.trust{padding:1.2rem 0;border-block:1px solid var(--line);background:var(--card)}
.trust ul{list-style:none;display:flex;flex-wrap:wrap;gap:.6rem 2rem;justify-content:center;font-weight:600;font-size:.95rem}.trust li::before{content:"✓";color:var(--brand);margin-right:.45rem;font-weight:800}`,
  services: `
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:1.25rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:1.75rem;position:relative}
.card b{display:grid;place-items:center;width:3.2rem;height:3.2rem;border-radius:1rem;background:color-mix(in srgb,var(--brand) 14%,#fff);color:var(--brand);font-family:var(--head);margin-bottom:1.1rem;transition:transform .3s}.card b svg{width:1.6rem;height:1.6rem}.card:hover b{transform:rotate(-6deg) scale(1.06)}
.card h3{font-size:1.3rem;margin-bottom:.4rem}.card p{color:var(--muted)}`,
  products: `
.pgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:1.25rem}
.prod{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}.prod img{width:100%;aspect-ratio:1;object-fit:cover}
.prod div{padding:1.1rem 1.2rem 1.3rem}.prod h3{font-size:1.15rem}.prod .price{color:var(--brand);font-weight:800;margin:.2rem 0}.prod p{color:var(--muted);font-size:.95rem}`,
  pricing: `
.ptable{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}
.ptable th,.ptable td{text-align:left;padding:1rem 1.2rem;border-bottom:1px solid var(--line);vertical-align:top}.ptable th{font-size:.78rem;text-transform:uppercase;letter-spacing:.1em;color:var(--muted);background:color-mix(in srgb,var(--brand) 6%,var(--card))}
.ptable td.price{font-weight:800;color:var(--brand);white-space:nowrap}.ptable tr:last-child td{border-bottom:0}.ptable tbody tr{transition:background .2s}.ptable tbody tr:hover{background:color-mix(in srgb,var(--brand) 5%,var(--card))}
@media (max-width:640px){.ptable,.ptable tbody,.ptable tr,.ptable td{display:block;width:100%}.ptable thead{display:none}
 .ptable tr{padding:.6rem 0;border-bottom:1px solid var(--line)}.ptable td{border:0;padding:.3rem 1.1rem}.ptable td::before{content:attr(data-label);display:block;font-size:.72rem;text-transform:uppercase;letter-spacing:.1em;color:var(--muted)}}`,
  gallery: `
.gallery{background:var(--ink);color:#fff}.gallery .head p{color:#b9bcc6}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:1rem}.grid figure{overflow:hidden;border-radius:var(--radius)}
.grid img{width:100%;aspect-ratio:1;object-fit:cover;transition:transform .6s}.grid figure:hover img{transform:scale(1.08)}
.grid figure:nth-child(even){margin-top:2rem}
@media (max-width:860px){.grid{grid-template-columns:1fr 1fr}.grid figure:nth-child(even){margin-top:0}}`,
  about: `
.about .wrap{display:grid;grid-template-columns:1fr 1fr;gap:3rem;align-items:center}
.about .pic{border-radius:calc(var(--radius) * 1.4);overflow:hidden;aspect-ratio:4/3;background:var(--line)}.about .pic img{width:100%;height:100%;object-fit:cover}
.about p{color:var(--muted);margin-bottom:1rem}`,
  testimonials: `
.quotes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:1.25rem}
blockquote{background:var(--card);border:1px solid var(--line);border-left:5px solid var(--brand);border-radius:var(--radius);padding:1.6rem;font-size:1.1rem}
blockquote cite{display:block;margin-top:.8rem;font-style:normal;font-weight:700;color:var(--muted);font-size:.95rem}`,
  faq: `
.faq{max-width:46rem}.faq details{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);margin-bottom:.8rem;transition:border-color .2s}
.faq details[open]{border-color:var(--brand)}.faq summary{cursor:pointer;padding:1.1rem 1.3rem;list-style:none;display:flex;justify-content:space-between;gap:1rem;align-items:center;min-height:44px}
.faq summary::-webkit-details-marker{display:none}.faq summary h3{font-size:1.05rem;font-family:var(--body);font-weight:700}.faq summary::after{content:"+";font-size:1.5rem;color:var(--brand);transition:transform .25s}
.faq details[open] summary::after{transform:rotate(45deg)}.faq details p{padding:0 1.3rem 1.2rem;color:var(--muted)}`,
  cta: `
.ctaband{background:var(--brand);color:#fff;border-radius:calc(var(--radius) * 1.6);padding:clamp(2rem,6vw,3.5rem);text-align:center;position:relative;overflow:hidden}
.ctaband h2{font-size:clamp(1.8rem,4vw,2.6rem);margin-bottom:.6rem}.ctaband p{opacity:.92;margin-bottom:1.4rem}.ctaband .ctas{justify-content:center}
.ctaband .btn-primary{background:#fff;color:var(--ink);box-shadow:none}.ctaband .btn-ghost{color:#fff}`,
  contact: `
.contact-box{display:grid;grid-template-columns:1fr 1fr;gap:2.5rem;align-items:start}
.contact-box ul{list-style:none;display:grid;gap:1rem}.contact-box li span{display:block;font-size:.75rem;text-transform:uppercase;letter-spacing:.12em;color:var(--muted)}
.contact-box li a,.contact-box li p{font-weight:700;font-size:1.1rem;text-decoration:none;overflow-wrap:anywhere}
.cform{display:grid;gap:.8rem;background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:1.5rem}
.cform label{display:grid;gap:.3rem;font-weight:600;font-size:.9rem}.cform input,.cform textarea{font:inherit;padding:.75rem .9rem;border:1px solid var(--line);border-radius:calc(var(--radius) * .6);background:var(--bg);min-height:44px;width:100%}
.cform input:focus,.cform textarea:focus{outline:3px solid color-mix(in srgb,var(--brand) 40%,transparent);border-color:var(--brand)}.cform small{color:var(--muted)}`,
  order: ORDER_CSS,
};

const RESPONSIVE_CSS = `
@media (max-width:860px){
  .burger{display:inline-flex}.nav .btn{display:none}
  .links{position:absolute;left:0;right:0;top:100%;flex-direction:column;gap:0;background:var(--bg);border-bottom:1px solid var(--line);max-height:0;overflow:hidden;transition:max-height .3s}
  .links a{padding:.95rem 4%;border-top:1px solid var(--line);font-size:1.05rem}
  .nvt:checked~.links{max-height:80vh}
  .hero .wrap,.about .wrap,.contact-box{grid-template-columns:1fr}
  .hero-img{aspect-ratio:4/3}
}
@media (max-width:600px){.hero h1{font-size:2.4rem}.btn{width:100%}.ctas{flex-direction:column}.nav .btn{display:none}}
`;

// ---------------------------------------------------------------------------------------------------
// Components. Each takes the shared context and returns HTML. Wrapped in marked comments so a single section can be
// found, replaced or regenerated without touching the rest of the page.
// ---------------------------------------------------------------------------------------------------
const ph = (c, w, h, label) => `/_ph/${w}x${h}/${label}?c=${c}`;
const section = (id, html) => `<!--s:${id}-->\n${html}\n<!--/s:${id}-->`;
const photo = (ctx, i, w, h, label) => ctx.b.images?.[i % Math.max(1, ctx.b.images.length)] || ph(ctx.c, w, h, label);
const alt = (ctx, what) => (ctx.b.images?.length ? `${ctx.name} — ${what}` : `${ctx.name} — ${what} (placeholder, replace with your own photo)`);

const COMPONENTS = {
  nav(ctx) {
    const links = ctx.spec.sections.filter((s) => ctx.navLabels[s]).map((s) => `<a href="#${s}">${ctx.navLabels[s]}</a>`).join('');
    return `<div class="progress" aria-hidden="true"></div>
<header class="nav"><div class="wrap">
  <a class="logo" href="#home">${ctx.b.logo ? `<img src="${esc(ctx.b.logo)}" alt="${esc(ctx.name)} logo">` : '<i></i>'}${esc(ctx.name)}</a>
  <input type="checkbox" id="nv" class="nvt" aria-label="Toggle menu"><label for="nv" class="burger" aria-hidden="true"><span></span></label>
  <nav class="links" aria-label="Main">${links}</nav>
  ${ctx.cta('btn btn-primary')}
</div></header>`;
  },
  hero(ctx) {
    const { b, spec } = ctx;
    const headline = b.tagline || ctx.name;
    const eyebrow = [b.tagline ? ctx.name : b.type, b.location].filter(Boolean).map((s) => String(s).trim()).join(' · ');
    const text = `${eyebrow ? `<span class="eyebrow rise" style="--d:0">${esc(eyebrow)}</span>` : ''}
      <h1 class="rise" style="--d:1">${esc(headline)}</h1>
      <p class="rise" style="--d:2">${esc(ctx.copy?.hero || b.description || `${ctx.name} is here to serve you with quality, care and a smile.`)}</p>
      <div class="ctas rise" style="--d:3">${ctx.cta('btn btn-primary')}${ctx.second}</div>`;
    if (spec.hero === 'slideshow') {
      const n = spec.slides;
      const keyframes = `@keyframes sw{0%{opacity:0}${(100 / (n * 6)).toFixed(2)}%{opacity:1}${(100 / n).toFixed(2)}%{opacity:1}${(100 / n + 100 / (n * 6)).toFixed(2)}%{opacity:0}100%{opacity:0}}`;
      const slides = Array.from({ length: n }, (_, i) => `<div class="slide" style="animation:sw ${n * 6}s linear infinite;animation-delay:${i * 6}s"><img src="${esc(photo(ctx, i, 1600, 900, `slide-${i + 1}`))}" alt="${i === 0 ? esc(alt(ctx, 'photo')) : ''}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}></div>`).join('');
      return `<style>${keyframes}</style><section id="home" class="hero"><div class="slides" aria-hidden="false">${slides}</div>
  <div class="wrap">${text}</div><div class="dots" aria-hidden="true">${'<i></i>'.repeat(n)}</div></section>`;
    }
    if (spec.hero === 'split')
      return `<section id="home" class="hero"><div class="wrap"><div>${text}</div>
  <div class="hero-img px rise" style="--d:2"><img src="${esc(photo(ctx, 0, 900, 1100, 'main-photo'))}" alt="${esc(alt(ctx, 'main photo'))}"></div></div></section>`;
    return `<section id="home" class="hero"><div class="wrap">${text}</div></section>`;
  },
  trust(ctx) {
    const { b } = ctx;
    const items = [
      b.location && `Based in ${esc(b.location)}`,
      b.hours && `Open ${esc(b.hours)}`,
      (b.whatsapp || b.phone) && 'Call or WhatsApp us directly',
      (b.testimonials || []).length && `${b.testimonials.length} customer review${b.testimonials.length > 1 ? 's' : ''} below`,
      b.instagram && `Follow @${esc(String(b.instagram).replace(/^@/, ''))}`,
    ].filter(Boolean).slice(0, 4);
    if (!items.length) return '';
    return section('trust', `<div class="trust"><div class="wrap"><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul></div></div>`);
  },
  services(ctx) {
    const items = ctx.services;
    return section('services', `<section id="services"><div class="wrap">
    <div class="head rv"><h2>${esc(ctx.profile.services[0])}</h2><p>${esc(ctx.profile.services[1])}</p></div>
    <div class="cards">${items.map(([t, d], i) => `<article class="card hov rv" style="animation-delay:${i * 60}ms"><b>${iconFor(t, i)}</b><h3>${esc(t)}</h3><p>${esc(d)}</p></article>`).join('\n')}</div>
  </div></section>`);
  },
  products(ctx) {
    return section('products', `<section id="products"><div class="wrap">
    <div class="head rv"><h2>${ctx.profile.key === 'food' ? 'Menu favourites' : 'Featured'}</h2><p>Message us to order or ask about availability.</p></div>
    <div class="pgrid">${ctx.b.products.map((p, i) => `<article class="prod hov rv"><img src="${esc(photo(ctx, i + 1, 600, 600, p.name.slice(0, 20)))}" alt="${esc(p.name)}" loading="lazy"><div><h3>${esc(p.name)}</h3>${p.price ? `<p class="price">${esc(p.price)}</p>` : ''}${p.desc ? `<p>${esc(p.desc)}</p>` : ''}</div></article>`).join('')}</div>
  </div></section>`);
  },
  pricing(ctx) {
    return section('pricing', `<section id="pricing"><div class="wrap">
    <div class="head rv"><h2>Prices</h2><p>Simple and upfront. Ask us if you need something different.</p></div>
    <div class="tablewrap rv"><table class="ptable"><thead><tr><th scope="col">Item</th><th scope="col">Details</th><th scope="col">Price</th></tr></thead><tbody>
    ${ctx.b.pricing.map((p) => `<tr><td data-label="Item"><b>${esc(p.name)}</b></td><td data-label="Details">${esc(p.desc)}</td><td class="price" data-label="Price">${esc(p.price)}</td></tr>`).join('\n')}
    </tbody></table></div></div></section>`);
  },
  gallery(ctx) {
    const n = 4;
    return section('gallery', `<section id="gallery" class="gallery"><div class="wrap">
    <div class="head rv"><h2>Take a look</h2><p>${ctx.b.images?.length ? 'A few photos from us.' : 'These pictures are placeholders until you upload your own.'}</p></div>
    <div class="grid">${Array.from({ length: n }, (_, i) => `<figure class="rvimg"><img src="${esc(photo(ctx, i + 1, 600, 600, `gallery-${i + 1}`))}" alt="${esc(alt(ctx, `photo ${i + 1}`))}" loading="lazy"></figure>`).join('')}</div>
  </div></section>`);
  },
  about(ctx) {
    const { b } = ctx;
    const body = ctx.copy?.about || b.about || b.description || '';
    return section('about', `<section id="about" class="about"><div class="wrap">
    <div class="pic rvimg px"><img src="${esc(photo(ctx, 2, 1000, 750, 'about-us'))}" alt="${esc(alt(ctx, 'about us'))}" loading="lazy"></div>
    <div class="rv"><span class="eyebrow">About us</span><div class="head" style="margin-bottom:1rem"><h2>${b.audience ? `Made for ${esc(b.audience.slice(0, 60))}` : 'Built on care and good work'}</h2></div>
      <p>${esc(body)}</p>${b.about && ctx.copy?.about && ctx.copy.about !== b.about ? `<p>${esc(b.about)}</p>` : ''}</div>
  </div></section>`);
  },
  testimonials(ctx) {
    return section('testimonials', `<section id="testimonials"><div class="wrap"><div class="head rv"><h2>What our customers say</h2></div>
    <div class="quotes">${ctx.b.testimonials.map((t) => `<blockquote class="hov rv">“${esc(t.quote)}”${t.by ? `<cite>— ${esc(t.by)}</cite>` : ''}</blockquote>`).join('')}</div></div></section>`);
  },
  faq(ctx) {
    return section('faq', `<section id="faq"><div class="wrap"><div class="head rv"><h2>Questions, answered</h2></div>
    <div class="faq rv">${ctx.b.faqs.map((f) => `<details><summary><h3>${esc(f.q)}</h3></summary><p>${esc(f.a)}</p></details>`).join('')}</div></div></section>`);
  },
  cta(ctx) {
    return section('cta', `<section id="cta" style="padding-bottom:0"><div class="wrap"><div class="ctaband rv"><h2>${esc(ctx.b.goals ? ctx.b.goals.slice(0, 70) : `Ready to work with ${ctx.name}?`)}</h2>
    <p>Message us, call, or stop by. We would love to hear from you.</p><div class="ctas">${ctx.cta('btn btn-primary')}${ctx.second}</div></div></div></section>`);
  },
  contact(ctx) {
    const { b } = ctx;
    const form = b.email
      ? `<form class="cform rv" action="mailto:${esc(b.email)}" method="post" enctype="text/plain"><h3>Send an enquiry</h3>
      <label>Your name<input name="Name" autocomplete="name" required></label><label>Phone or email<input name="Reply to" autocomplete="tel" required></label>
      <label>How can we help?<textarea name="Message" rows="4" required></textarea></label>
      <button class="btn btn-primary" type="submit">Send enquiry</button><small>This opens your email app with your message ready to send.</small></form>`
      : '';
    return section('contact', `<section id="contact"><div class="wrap"><div class="head rv"><h2>Get in touch</h2><p>The quickest way to reach us is below.</p></div>
    <div class="contact-box"><ul class="rv">${ctx.contactRows}</ul>${form}</div></div></section>`);
  },
  order(ctx) {
    return section('order', orderSection(ctx.b));
  },
  footer(ctx) {
    const { b } = ctx;
    const social = [['Instagram', b.instagram && `https://instagram.com/${String(b.instagram).replace(/^@/, '')}`], ['Facebook', b.facebook], ['TikTok', b.tiktok], ['LinkedIn', b.linkedin], ['Website', b.website]]
      .filter(([, u]) => u && /^https?:\/\//i.test(u)).map(([n, u]) => `<a href="${esc(u)}" rel="noopener" target="_blank">${n}</a>`).join('');
    return `<footer><div class="wrap"><span>© ${new Date().getFullYear()} ${esc(ctx.name)}${b.location ? ` · ${esc(b.location)}` : ''}</span>${social ? `<span class="social">${social}</span>` : ''}</div></footer>`;
  },
};

const NAV_LABELS = { order: 'Order', services: 'Services', products: 'Menu & products', pricing: 'Prices', gallery: 'Gallery', about: 'About', testimonials: 'Reviews', faq: 'FAQ', contact: 'Contact' };
const HERO_CSS = { slideshow: 'heroSlideshow', split: 'heroSplit', centered: 'heroCentered', dark: 'heroDark' };

function structuredData(ctx) {
  const { b } = ctx;
  const data = { '@context': 'https://schema.org', '@type': 'LocalBusiness', name: ctx.name, description: (b.description || '').slice(0, 300) || undefined,
    telephone: b.phone || undefined, email: b.email || undefined, address: b.location ? { '@type': 'PostalAddress', addressLocality: b.location } : undefined,
    openingHours: b.hours || undefined, sameAs: [b.facebook, b.linkedin, b.website].filter((u) => /^https?:\/\//.test(u || '')) };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/**
 * Assemble a full page from the brief. `copy` is writer-agent text (hero line, three services, about) which replaces
 * stock wording but never the owner's real details.
 */
export function renderSite(brief, copy = null, spec = designSpec(brief)) {
  const b = brief || {};
  const name = (b.name || 'Your Business').trim();
  const base = PRESETS.find((p) => p.re.test(`${b.type || ''} ${b.description || ''}`)) || DEFAULT_PRESET;
  const profile = profileFor(b);
  const vibe = VIBES[spec.vibe];
  const brand = pickColor(b.color, base.color);
  const c = brand.slice(1);
  const wa = waDigits(b.whatsapp);
  const tel = String(b.phone || '').replace(/[^\d+]/g, '');
  const ownerServices = (b.services || []).map((s) => [s.title, s.desc || '']);
  const services = (ownerServices.length ? ownerServices : copy?.services?.length ? copy.services : base.services).slice(0, 6);
  const ctaLabel = esc(spec.cta);
  const ctaHref = spec.sections.includes('order') ? '#order' : wa ? `https://wa.me/${wa}?text=${encodeURIComponent(`Hi ${name}, I found you online.`)}` : tel ? `tel:${esc(tel)}` : b.email ? `mailto:${esc(b.email)}` : '#contact';
  const ctaFn = (cls) => `<a class="${cls}" href="${ctaHref}">${ctaLabel}</a>`;
  const second = wa && tel ? `<a class="btn btn-ghost" href="tel:${esc(tel)}">Call ${esc(b.phone)}</a>` : `<a class="btn btn-ghost" href="#services">${spec.sections.includes('products') ? 'See the menu' : 'See what we offer'}</a>`;
  const contactRows = [
    b.phone && `<li><span>Phone</span><a href="tel:${esc(tel)}">${esc(b.phone)}</a></li>`,
    wa && `<li><span>WhatsApp</span><a href="https://wa.me/${wa}">Message us</a></li>`,
    b.email && `<li><span>Email</span><a href="mailto:${esc(b.email)}">${esc(b.email)}</a></li>`,
    b.location && `<li><span>Find us</span><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${b.location}`)}">${esc(b.location)}</a></li>`,
    b.hours && `<li><span>Hours</span><p>${esc(b.hours)}</p></li>`,
  ].filter(Boolean).join('\n');
  const ctx = { b, name, brand, c, spec, profile, copy, services, cta: ctaFn, second, contactRows, navLabels: NAV_LABELS };
  const desc = (b.description || `${name} is here to serve you with quality, care and a smile. Get in touch today.`).trim();

  const css = [BASE_CSS, MOTION_CSS, COMPONENT_CSS[HERO_CSS[spec.hero]], ...new Set(spec.sections.filter((s) => COMPONENT_CSS[s]).map((s) => COMPONENT_CSS[s])), RESPONSIVE_CSS].join('\n');
  const body = spec.sections.map((s) => (s === 'hero' ? COMPONENTS.hero(ctx) : COMPONENTS[s](ctx))).filter(Boolean);
  const title = `${name}${b.type ? ` — ${b.type}` : ''}${b.location ? ` in ${b.location}` : ''}`.slice(0, 70);
  const d = vibe;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc.slice(0, 155))}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc.slice(0, 155))}"><meta property="og:type" content="website">
<meta name="theme-color" content="${brand}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?${d.fonts}&display=swap" rel="stylesheet">
<script type="application/ld+json">${structuredData(ctx)}</script>
<style>
:root{--brand:${brand};--ink:#14161c;--muted:#5b6170;--bg:#fbfaf7;--card:#fff;--line:#e8e5de;--radius:${d.radius};--hw:${d.weight};--head:'${d.head}',system-ui,sans-serif;--body:'${d.body}',system-ui,sans-serif}
${css}
</style>
</head>
<body>
${COMPONENTS.nav(ctx)}
<main>
${body.join('\n\n')}
</main>
${COMPONENTS.footer(ctx)}
</body>
</html>
`;
}

/** What a build used, for the activity log and for cost reporting. */
export const describeSpec = (spec) => `${spec.label}: ${spec.hero} hero, ${spec.sections.join(' → ')}`;
export const libraryStats = () => ({ components: Object.keys(COMPONENTS).length + Object.keys(COMPONENT_CSS).length, profiles: PROFILES.length + 1 });

export function templateSite(brief, copy = null) {
  return renderSite(brief, copy);
}
