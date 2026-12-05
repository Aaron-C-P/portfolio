// Client dashboard: sign up, build a site with AI, edit it, publish it, manage the plan.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const app = $('#app');
let ME = null;
let unsaved = false;

window.addEventListener('beforeunload', (e) => {
  if (unsaved) {
    e.preventDefault();
    e.returnValue = '';
  }
});

async function api(path, { method = 'GET', body } = {}) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch('/api' + path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong.');
    Object.assign(err, { status: res.status, code: data.code, data });
    throw err;
  }
  return data;
}

function toast(html, bad = false, ms = 4200) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.innerHTML = html;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), ms);
}
const fail = (e) => toast(esc(e.message || e), true);

function modal(html, onMount) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => ov.remove();
  ov.addEventListener('click', (e) => {
    if (e.target === ov || e.target.closest('[data-close]')) close();
  });
  document.body.append(ov);
  onMount?.(ov.firstElementChild, close);
  return close;
}

const timeAgo = (t) => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};
const daysLeft = (t) => Math.max(0, Math.ceil((t - Date.now()) / 864e5));
const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const slugify = (s) =>
  String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/g, '');
const debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};

function statusPill(site) {
  if (site.adminLocked) return `<span class="pill offline">Paused by support</span>`;
  if (site.status === 'published' && site.hasUnpublishedChanges) return `<span class="pill changes">Live · unpublished edits</span>`;
  if (site.status === 'published') return `<span class="pill live">Live</span>`;
  if (site.status === 'offline') return `<span class="pill offline">Offline</span>`;
  return `<span class="pill draft">Draft</span>`;
}

const TIPS = [
  'Tip: once it’s built, tap any text on your site to change it.',
  'Tip: in edit mode, tap a photo to swap in your own.',
  'Tip: ask the AI things like “add a price list” or “make it more colourful”.',
  'Tip: nothing goes live until you press Publish.',
];

// The team. Each agent only speaks when the build actually does that job, so the roster below reflects real progress.
const AGENTS = {
  lead: ['LD', 'Lead Developer', 'Plans and reviews'], research: ['RS', 'Research', 'Reads your details'], design: ['DS', 'Design', 'Picks the layout'],
  writer: ['CW', 'Content Writer', 'Writes the words'], marketing: ['MK', 'Marketing', 'Call to action'], builder: ['PB', 'Page Builder', 'Assembles the page'],
  seo: ['SE', 'SEO', 'Search checks'], qa: ['QA', 'Quality', 'Page checks'], responsive: ['RT', 'Responsive', 'Phone and tablet checks'], system: ['★', 'Studio', ''],
};
const ROSTER = ['research', 'design', 'lead', 'writer', 'marketing', 'builder', 'seo', 'qa', 'responsive'];
function rosterHtml() {
  return `<div class="roster" aria-label="Team status">${ROSTER.map((k) => `<div class="rm" data-agent="${k}" title="${esc(AGENTS[k][2])}"><i>${AGENTS[k][0]}</i><span>${esc(AGENTS[k][1])}</span><em>waiting</em></div>`).join('')}</div>`;
}
function markAgent(ov, ev) {
  const roster = $('.roster', ov);
  if (!roster) return;
  const el = $(`[data-agent="${ev.from}"]`, roster);
  const settle = ev.kind === 'check' || ev.kind === 'approve' || ev.kind === 'draft';
  $$('.rm.active', roster).forEach((x) => { if (x !== el) { x.classList.remove('active'); x.classList.add('done'); $('em', x).textContent = 'done'; } });
  if (!el) return;
  el.classList.toggle('bad', ev.kind === 'fail');
  el.classList.toggle('done', settle);
  el.classList.toggle('active', !settle);
  $('em', el).textContent = ev.kind === 'fail' ? 'problem' : settle ? 'done' : 'working';
}
function addTeamLine(box, ev) {
  const [badge, name] = AGENTS[ev.from] || ['?', ev.from];
  const to = ev.to && AGENTS[ev.to] ? ` → ${AGENTS[ev.to][1]}` : '';
  const row = document.createElement('div');
  row.className = `msg ${ev.from} ${ev.kind}`;
  row.innerHTML = `<i>${esc(badge)}</i><div><b>${esc(name)}${esc(to)}</b>${ev.kind === 'fail' ? ' <em>problem</em>' : ev.kind === 'replan' ? ' <em>new plan</em>' : ev.kind === 'check' ? ' <em class="ok">checked</em>' : ''}<p>${esc(ev.text)}</p></div>`;
  box.append(row);
  box.scrollTop = box.scrollHeight;
}

const fmtBytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);

// Shows the building screen while a background AI job runs.
function runJob(jobId, title = 'Building your website', siteId = null) {
  return new Promise((resolve, reject) => {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="modal building"><div class="orb"></div><h2>${esc(title)}</h2>
      <p class="muted" data-msg>Starting…</p><div class="progress"><i></i></div>
      ${siteId ? '<div class="livepreview" data-live><span class="small muted">Live preview</span><div class="lpframe"><iframe sandbox="allow-same-origin" tabindex="-1" title="Live preview of your site"></iframe></div></div>' : ''}
      ${rosterHtml()}
      <div class="team" aria-live="polite" aria-label="Your build team"></div><p class="small muted" data-tip></p></div>`;
    let seq = 0;
    document.body.append(ov);
    let i = 0;
    const tip = () => ($('[data-tip]', ov).textContent = TIPS[i++ % TIPS.length]);
    tip();
    const tipTimer = setInterval(tip, 5000);
    const lp = $('[data-live] iframe', ov);
    const showLive = () => {
      if (!lp) return;
      lp.style.transform = `scale(${lp.parentElement.clientWidth / 1280})`;
      lp.src = `/preview/${siteId}/?t=${Date.now()}`;
    };
    if (lp) setTimeout(showLive, 50);
    const liveTimer = lp ? setInterval(showLive, 3000) : null;
    const finish = (fn, v) => {
      clearInterval(tipTimer);
      clearInterval(liveTimer);
      clearInterval(poll);
      ov.remove();
      fn(v);
    };
    const poll = setInterval(async () => {
      try {
        const { job, events = [] } = await api(`/jobs/${jobId}?after=${seq}`);
        for (const ev of events) {
          seq = ev.seq;
          addTeamLine($('.team', ov), ev);
          markAgent(ov, ev);
        }
        $('.progress i', ov).style.width = `${job.progress}%`;
        if (job.message) $('[data-msg]', ov).textContent = job.message;
        if (job.status === 'done') {
          $('.progress i', ov).style.width = '100%';
          clearInterval(poll);
          setTimeout(() => finish(resolve, job), 400);
        } else if (job.status === 'error') finish(reject, new Error(job.error || 'Something went wrong.'));
      } catch (e) {
        if (e.status === 401 || e.status === 404) finish(reject, e);
      }
    }, 1200);
  });
}

function planNeeded(message) {
  modal(`<h2>Choose a plan</h2><p class="muted">${esc(message)}</p>
    <div class="actions"><button class="btn btn-ghost" data-close>Not now</button><a class="btn btn-dark" href="#billing" data-close>See plans</a></div>`);
}

// ---------------- routing ----------------
async function loadMe() {
  ME = await api('/me');
  return ME;
}

async function route() {
  unsaved = false;
  const hash = location.hash || '#/';
  try {
    await loadMe();
  } catch (e) {
    app.innerHTML = `<div class="page"><p>Can’t reach the server. ${esc(e.message)}</p></div>`;
    return;
  }
  document.title = `${ME.brand} — Dashboard`;
  if (!ME.user) return viewAuth(hash === '#login' ? 'login' : 'signup');
  if (hash === '#signup' || hash === '#login') return (location.hash = '#/');
  if (hash.startsWith('#site/')) return viewBuilder(hash.slice(6));
  if (hash === '#new') return viewNew();
  if (hash === '#billing') return viewBilling();
  return viewDashboard();
}
window.addEventListener('hashchange', route);
route();

function shell(active, inner) {
  return `<header class="topbar"><div class="in">
      <a class="logo" href="#/"><i><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#12141a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="14" rx="3.6" ry="4.4" fill="#12141a" fill-opacity=".25"/><circle cx="12" cy="8.2" r="1.9" fill="#12141a" fill-opacity=".25"/><path d="M9 11.5 5 8 2.5 9.5M8.6 14.2 3.5 14.2 2 17M9 16.8 5.5 20 4 22M15 11.5 19 8 21.5 9.5M15.4 14.2 20.5 14.2 22 17M15 16.8 18.5 20 20 22"/></svg></i><span class="word">${esc(ME.brand)}</span></a>
      <nav class="nav">
        <a href="#/" class="${active === 'sites' ? 'on' : ''}">My websites</a>
        <a href="#billing" class="${active === 'billing' ? 'on' : ''}">Plan</a>
        ${ME.user.isAdmin ? '<a href="/admin">Admin</a>' : ''}
      </nav>
      <div class="spacer"></div>
      <button class="btn btn-line btn-sm" data-logout>Log out</button>
    </div></header><main class="page">${inner}</main>`;
}
function bindShell() {
  $('[data-logout]').onclick = async () => {
    await api('/auth/logout', { method: 'POST' });
    location.hash = '#login';
  };
}

function accountBanner() {
  const a = ME.account;
  if (!a.active)
    return `<div class="banner bad"><p><b>Your plan has ended.</b> Your websites are offline until you choose a plan — nothing has been deleted.</p><a class="btn btn-dark btn-sm" href="#billing">Choose a plan</a></div>`;
  if (a.reason === 'trial') {
    const d = daysLeft(a.until);
    return `<div class="banner trial"><p><b>Free trial:</b> ${d} day${d === 1 ? '' : 's'} left. Pick a plan any time to keep your site online.</p><a class="btn btn-dark btn-sm" href="#billing">See plans</a></div>`;
  }
  if (a.status === 'past_due')
    return `<div class="banner bad"><p><b>Your last payment didn’t go through.</b> Update your card to keep your site online.</p><a class="btn btn-dark btn-sm" href="#billing">Fix payment</a></div>`;
  if (a.status === 'cancelled')
    return `<div class="banner trial"><p>Your subscription is cancelled and ends on <b>${fmtDate(a.until)}</b>. Your site goes offline after that.</p><a class="btn btn-dark btn-sm" href="#billing">Keep my site</a></div>`;
  return '';
}

// ---------------- sign up / log in ----------------
function viewAuth(mode) {
  app.innerHTML = `<div class="auth">
    <section class="pitch">
      <a class="logo" href="/"><i><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#12141a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="14" rx="3.6" ry="4.4" fill="#12141a" fill-opacity=".25"/><circle cx="12" cy="8.2" r="1.9" fill="#12141a" fill-opacity=".25"/><path d="M9 11.5 5 8 2.5 9.5M8.6 14.2 3.5 14.2 2 17M9 16.8 5.5 20 4 22M15 11.5 19 8 21.5 9.5M15.4 14.2 20.5 14.2 22 17M15 16.8 18.5 20 20 22"/></svg></i>${esc(ME.brand)}</a>
      <div style="position:relative;z-index:1">
        <h1>Let’s web you in.</h1>
        <p>Tell us about your business and AI builds your website in about a minute. Change it any time from your phone — no tech skills, no waiting on a developer.</p>
        <ul>
          <li>Your own link: <b>yourname.${esc(ME.siteDomain || '')}</b></li>
          <li>Change words and photos yourself, any time</li>
          <li>Ask the AI for bigger changes</li>
          <li>Pause or cancel whenever you want</li>
        </ul>
      </div>
      <p class="small" style="color:#7d828f;position:relative;z-index:1">© ${new Date().getFullYear()} ${esc(ME.brand)}</p>
    </section>
    <section class="panel">
      <form class="stack" novalidate>
        <div class="tabs"><button type="button" data-mode="signup">Create account</button><button type="button" data-mode="login">Log in</button></div>
        <div><h2 data-h style="font-size:28px"></h2><p class="muted" data-sub></p></div>
        <label class="field" data-namef>Your name<input class="input" name="name" autocomplete="name"></label>
        <label class="field">Email<input class="input" name="email" type="email" autocomplete="email" inputmode="email" required></label>
        <label class="field">Password<input class="input" name="password" type="password" required minlength="8"></label>
        <p class="error-text" data-err></p>
        <button class="btn btn-dark btn-lg btn-block" data-submit></button>
      </form>
    </section>
  </div>`;
  const form = $('form');
  const set = (m) => {
    mode = m;
    $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    $('[data-namef]').classList.toggle('hidden', m === 'login');
    $('[data-h]').textContent = m === 'login' ? 'Welcome back' : 'Build your website free';
    $('[data-sub]').textContent = m === 'login' ? 'Log in to edit your website.' : `${ME.trialDays}-day free trial. No card needed.`;
    $('[data-submit]').textContent = m === 'login' ? 'Log in' : 'Create my account';
    form.password.autocomplete = m === 'login' ? 'current-password' : 'new-password';
    $('[data-err]').textContent = '';
    history.replaceState(null, '', `#${m}`);
  };
  $$('.tabs button').forEach((b) => (b.onclick = () => set(b.dataset.mode)));
  set(mode);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('[data-submit]');
    btn.disabled = true;
    try {
      await api(`/auth/${mode}`, {
        method: 'POST',
        body: { name: form.name.value, email: form.email.value, password: form.password.value },
      });
      location.hash = mode === 'signup' ? '#new' : '#/';
    } catch (err) {
      $('[data-err]').textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  };
}

// ---------------- dashboard ----------------
async function viewDashboard() {
  const { sites } = await api('/sites');
  const L = ME.limits;
  const canAdd = sites.length < L.maxSites;
  app.innerHTML = shell('sites', `
    ${accountBanner()}
    <div class="page-head">
      <div><h1>Your websites</h1><p class="muted">Build, edit and publish — right from your phone if you like.</p></div>
      ${sites.length ? `<a class="btn btn-gold" href="#new" ${canAdd ? '' : 'data-limit'}>+ New website</a>` : ''}
    </div>
    ${sites.length ? `<div class="sites">${sites.map(siteCard).join('')}</div>` : `
      <div class="card empty">
        <div class="art">✨</div>
        <h2>Let’s build your first website</h2>
        <p class="muted" style="max-width:32rem">Answer a few questions about your business and the AI designs a full website in about a minute. You can change anything after.</p>
        <a class="btn btn-gold btn-lg" href="#new">Build my website</a>
      </div>`}
    ${ME.aiEnabled ? `
      <div class="card" style="padding:18px;margin-top:22px;max-width:420px">
        <div style="display:flex;justify-content:space-between"><b>AI edits this month</b><span class="muted">${L.aiUsed} / ${L.aiPerMonth}</span></div>
        <div class="meter" style="margin-top:10px"><i style="width:${Math.min(100, (L.aiUsed / Math.max(1, L.aiPerMonth)) * 100)}%"></i></div>
      </div>` : ''}
  `);
  bindShell();
  $$('.thumb iframe').forEach((f) => (f.style.transform = `scale(${f.parentElement.clientWidth / 1280})`));
  $$('[data-usage]').forEach(async (p) => {
    try {
      const { usage: u } = await api('/sites/' + p.dataset.usage + '/usage');
      p.textContent = 'Storage: ' + fmtBytes(u.totalBytes) + ' · ' + u.bucketFiles + ' file' + (u.bucketFiles === 1 ? '' : 's') + ' in the bucket · ' + u.versions + ' saved version' + (u.versions === 1 ? '' : 's');
    } catch {
      p.textContent = '';
    }
  });
  $$('[data-limit]').forEach(
    (a) =>
      (a.onclick = (e) => {
        e.preventDefault();
        planNeeded(`Your plan includes ${L.maxSites} website${L.maxSites === 1 ? '' : 's'}. Upgrade to add more.`);
      }),
  );
}

function siteCard(s) {
  const host = s.url.replace(/^https?:\/\//, '');
  return `<article class="card site-card">
    <a class="thumb" href="#site/${s.id}" aria-label="Edit ${esc(s.name)}">
      ${s.hasContent ? `<iframe src="/preview/${s.id}/" loading="lazy" tabindex="-1" sandbox="allow-same-origin" title="Preview of ${esc(s.name)}"></iframe>` : ''}
    </a>
    <div class="body">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><h3>${esc(s.name)}</h3>${statusPill(s)}</div>
      <a class="link" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(host)}</a>
      <p class="small muted" data-usage="${s.id}">Storage: checking…</p>
      <div class="actions">
        <a class="btn btn-dark btn-sm" href="#site/${s.id}">Edit site</a>
        ${s.status === 'published' ? `<a class="btn btn-line btn-sm" href="${esc(s.url)}" target="_blank" rel="noopener">View live ↗</a>` : ''}
      </div>
    </div>
  </article>`;
}

// ---------------- new site ----------------
const TYPES = ['Barber shop', 'Hair salon', 'Nail tech', 'Restaurant', 'Cook shop', 'Bakery', 'Bar & grill', 'Catering', 'Plumber', 'Electrician', 'Contractor', 'Auto mechanic', 'Cleaning service', 'Tutor', 'School', 'Church', 'Tour company', 'Taxi & transfers', 'Clothing store', 'Photographer', 'Fitness trainer', 'Event planner', 'Real estate', 'Other'];
const VIBES = ['Modern', 'Studio', 'Elegant', 'Artisan', 'Bold', 'Playful'];
const COLORS = ['#0f766e', '#15803d', '#1d4ed8', '#7c3aed', '#be185d', '#dc2626', '#ea580c', '#b8860b', '#111827'];

const toLines = (arr, keys) => (arr || []).map((o) => keys.map((k) => o[k] || '').join(' | ').replace(/( \| )+$/, '')).join('\n');
const fromLines = (text, keys) => String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const p = l.split('|').map((x) => x.trim());
  return Object.fromEntries(keys.map((k, i) => [k, p[i] || '']));
});

function briefFields(b = {}) {
  return `
    <label class="field">Business name<input class="input" name="name" required maxlength="80" value="${esc(b.name)}" placeholder="e.g. Fresh Cutz Barber Shop"></label>
    <label class="field">What kind of business is it?<input class="input" name="type" list="types" value="${esc(b.type)}" placeholder="e.g. Barber shop"></label>
    <datalist id="types">${TYPES.map((t) => `<option value="${t}">`).join('')}</datalist>
    <label class="field">Describe your business <span class="hint">What do you sell or do? Who are your customers? What makes you different? Prices are welcome too.</span>
      <textarea class="input" name="description" rows="4" maxlength="1500" placeholder="e.g. Neighbourhood barber in Portmore since 2015. Fades, line-ups, beard trims and kids cuts. Walk-ins welcome, Saturday is our busiest day.">${esc(b.description)}</textarea></label>
    <div class="section-title">How customers reach you</div>
    <div class="row2">
      <label class="field">WhatsApp number<input class="input" name="whatsapp" inputmode="tel" value="${esc(b.whatsapp)}" placeholder="876 555 1234"></label>
      <label class="field">Phone<input class="input" name="phone" inputmode="tel" value="${esc(b.phone)}" placeholder="876 555 1234"></label>
      <label class="field">Email<input class="input" name="email" type="email" value="${esc(b.email)}" placeholder="you@example.com"></label>
      <label class="field">Location / address<input class="input" name="location" value="${esc(b.location)}" placeholder="e.g. Half Way Tree, Kingston"></label>
    </div>
    <details class="more" ${(b.tagline || b.services?.length || b.products?.length || b.pricing?.length || b.faqs?.length || b.testimonials?.length) ? 'open' : ''}><summary>More details (optional): products, prices, reviews, FAQ</summary>
      <div class="stack">
        <label class="field">Tagline <span class="hint">A short slogan for your headline. Leave blank to use your business name.</span><input class="input" name="tagline" maxlength="120" value="${esc(b.tagline)}"></label>
        <label class="field">Who are your customers?<input class="input" name="audience" maxlength="300" value="${esc(b.audience)}" placeholder="e.g. families in Mandeville, small businesses"></label>
        <label class="field">What should the website achieve?<input class="input" name="goals" maxlength="300" value="${esc(b.goals)}" placeholder="e.g. more bookings, phone calls, online orders"></label>
        <label class="field">Main button text<input class="input" name="cta" maxlength="40" value="${esc(b.cta)}" placeholder="e.g. Book now, Get a quote, Order now"></label>
        <label class="field">Services <span class="hint">One per line: Name | short description</span><textarea class="input" name="services" rows="3">${esc(toLines(b.services, ['title', 'desc']))}</textarea></label>
        <label class="field">Products <span class="hint">One per line: Name | price | description</span><textarea class="input" name="products" rows="3">${esc(toLines(b.products, ['name', 'price', 'desc']))}</textarea></label>
        <label class="field">Prices <span class="hint">One per line: Item | price | what is included</span><textarea class="input" name="pricing" rows="3">${esc(toLines(b.pricing, ['name', 'price', 'desc']))}</textarea></label>
        <label class="field">Customer reviews <span class="hint">Real ones only. One per line: What they said | Their name</span><textarea class="input" name="testimonials" rows="3">${esc(toLines(b.testimonials, ['quote', 'by']))}</textarea></label>
        <label class="field">Frequently asked questions <span class="hint">One per line: Question? | Answer</span><textarea class="input" name="faqs" rows="3">${esc(toLines(b.faqs, ['q', 'a']))}</textarea></label>
        <label class="field">Facebook page link<input class="input" name="facebook" value="${esc(b.facebook)}" placeholder="https://facebook.com/yourbusiness"></label>
        <label class="field">Opening hours<input class="input" name="hours" value="${esc(b.hours)}" placeholder="Mon–Sat 9am–7pm"></label>
        <label class="field">Instagram<input class="input" name="instagram" value="${esc(b.instagram)}" placeholder="@yourbusiness"></label>
        <label class="field">Anything else the AI should know?<textarea class="input" name="extra" rows="3" placeholder="Sections you want, your slogan, specials…">${esc(b.extra)}</textarea></label>
      </div>
    </details>
    <div class="section-title">Look & feel</div>
    <div class="chips" data-vibes>${VIBES.map((v) => `<button type="button" class="chip ${String(b.vibe || 'Modern').toLowerCase() === v.toLowerCase() ? 'on' : ''}" data-v="${v}">${v}</button>`).join('')}</div>
    <div class="chips" data-colors style="align-items:center">
      <button type="button" class="chip ${b.color ? '' : 'on'}" data-c="">Let AI choose</button>
      ${COLORS.map((c) => `<button type="button" class="swatch ${b.color === c ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="Colour ${c}"></button>`).join('')}
    </div>`;
}

function readBrief(form) {
  const v = (n) => form.elements[n]?.value?.trim() || '';
  return {
    name: v('name'), type: v('type'), description: v('description'), whatsapp: v('whatsapp'), phone: v('phone'),
    email: v('email'), location: v('location'), hours: v('hours'), instagram: v('instagram'), extra: v('extra'),
    vibe: $('[data-vibes] .on', form)?.dataset.v || 'Modern',
    color: $('[data-colors] .on', form)?.dataset.c || '',
    tagline: v('tagline'), audience: v('audience'), goals: v('goals'), cta: v('cta'), facebook: v('facebook'),
    // lists are only sent when the form has the field, so a redesign never wipes what the form did not show
    ...(form.elements.services ? { services: fromLines(v('services'), ['title', 'desc']), products: fromLines(v('products'), ['name', 'price', 'desc']), pricing: fromLines(v('pricing'), ['name', 'price', 'desc']), testimonials: fromLines(v('testimonials'), ['quote', 'by']), faqs: fromLines(v('faqs'), ['q', 'a']) } : {}),
  };
}

function bindChips(form) {
  $$('[data-vibes] .chip', form).forEach((b) => (b.onclick = () => {
    $$('[data-vibes] .chip', form).forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
  }));
  $$('[data-colors] [data-c]', form).forEach((b) => (b.onclick = () => {
    $$('[data-colors] [data-c]', form).forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
  }));
}

function bindSlug(input, statusEl, current) {
  const check = debounce(async () => {
    const slug = slugify(input.value);
    if (!slug) return (statusEl.textContent = '');
    if (slug === current) {
      statusEl.className = 'slug-status ok';
      return (statusEl.textContent = '✓ This is your current address');
    }
    try {
      const r = await api(`/slug-check?slug=${encodeURIComponent(slug)}`);
      statusEl.className = 'slug-status ' + (r.problem ? 'bad' : 'ok');
      statusEl.textContent = r.problem ? r.problem : `✓ ${r.url.replace(/^https?:\/\//, '')} is available`;
    } catch {}
  }, 350);
  input.addEventListener('input', check);
  return check;
}

// ---- AI model picker (free OpenRouter models) ----
let MODELS = null;
async function loadModels() {
  if (!ME.aiEnabled || ME.aiProvider !== 'openrouter') return null;
  if (!MODELS) {
    try { MODELS = await api('/ai/models'); } catch { MODELS = { models: [], daily: null }; }
  }
  return MODELS;
}
const chosenModel = () => { try { return localStorage.getItem('aiModel') || ''; } catch { return ''; } };
function modelPicker(m) {
  if (!m || !m.models.length) return '';
  const cur = chosenModel();
  const left = m.daily ? `<span class="small muted">${m.daily.left} of ${m.daily.limit} free AI requests left today</span>` : '';
  return `<label class="field">AI model
    <select class="input" name="model" data-model>${m.models.map((x, i) => `<option value="${esc(x.id)}" ${(cur ? cur === x.id : i === 0) ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
    <span class="small muted">Free models. If one is busy, the next is tried automatically.</span> ${left}</label>`;
}
function bindModel(root) {
  const sel = $('[data-model]', root);
  if (sel) sel.onchange = () => { try { localStorage.setItem('aiModel', sel.value); } catch {} };
}

async function uploadAsset(siteId, file) {
  const { blob, name } = await shrinkImage(file);
  const res = await fetch(`/api/sites/${siteId}/assets`, { method: 'POST', headers: { 'x-filename': encodeURIComponent(name), 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || 'That photo could not be uploaded.');
  return d.path;
}

async function viewNew() {
  const models = await loadModels();
  app.innerHTML = shell('sites', `
    <div class="wizard">
      ${accountBanner()}
      <div class="page-head"><div><h1>Build a new website</h1><p class="muted">The more you tell us, the better your site. Everything can be changed later.</p></div></div>
      <section class="card start" data-start>
        <div class="start-head"><div><h2>Start from your business document</h2><p class="muted small">Optional. Fill in one form and we will read it, so you do not have to type everything here.</p></div><span class="pill changes">DOCX · PDF · text</span></div>
        <ol class="steps">
          <li><b>Download</b> the form <a class="btn btn-line btn-sm" href="/api/brief/template.docx" download>Word (.docx)</a> <a class="btn btn-ghost btn-sm" href="/api/brief/template.txt" download>Plain text</a></li>
          <li><b>Fill it in</b> on your computer or phone. Leave blank what does not apply: we ask instead of inventing.</li>
          <li><b>Upload</b> it here <label class="btn btn-dark btn-sm filebtn">Choose completed form<input type="file" data-doc accept=".docx,.pdf,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" hidden></label></li>
        </ol>
        <p class="doc-status" data-doc-status role="status" aria-live="polite"></p>
        <div class="followups hidden" data-followups></div>
      </section>
      <form class="card stack" novalidate>
        ${briefFields()}
        <div class="section-title">Your logo and photos</div>
        <p class="small muted">Optional. Your own pictures make the site feel like yours. Until you add them, the site shows clearly marked placeholder pictures.</p>
        <div class="row2">
          <label class="field">Logo<input type="file" accept="image/*" data-logo class="input"></label>
          <label class="field">Photos (up to 6)<input type="file" accept="image/*" multiple data-photos class="input"></label>
        </div>
        <div class="thumbs" data-thumbs></div>
        ${modelPicker(models)}
        <div class="section-title">Your web address</div>
        <div class="slug-field"><input name="slug" placeholder="your-business" autocapitalize="off" autocomplete="off" spellcheck="false"><span>.${esc(ME.siteDomain)}</span></div>
        <p class="slug-status" data-slug-status></p>
        <p class="error-text" data-err></p>
        <button class="btn btn-gold btn-lg">Build my website ✨</button>
      </form>
    </div>`);
  bindShell();
  const form = $('form');
  bindChips(form);
  bindModel(form);
  try {
    // Coming from an example on the home page: start with that kind of business.
    const startType = sessionStorage.getItem('startType');
    if (startType) { form.type.value = startType; sessionStorage.removeItem('startType'); }
  } catch {}
  let slugTouched = false;
  const check = bindSlug(form.slug, $('[data-slug-status]'));
  form.slug.addEventListener('input', () => (slugTouched = true));
  form.name.addEventListener('input', () => {
    if (!slugTouched) {
      form.slug.value = slugify(form.name.value);
      check();
    }
  });
  // ----- business document: upload, read, pre-fill, ask about what is missing -----
  const docStatus = $('[data-doc-status]');
  const setVal = (n, v) => { if (form.elements[n] && v) form.elements[n].value = v; };
  $('[data-doc]').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    docStatus.className = 'doc-status';
    docStatus.textContent = `Reading ${file.name}…`;
    try {
      const res = await fetch('/api/brief/extract?' + (chosenModel() ? 'model=' + encodeURIComponent(chosenModel()) : ''), { method: 'POST', headers: { 'x-filename': encodeURIComponent(file.name), 'Content-Type': 'application/octet-stream' }, body: file });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'We could not read that file.');
      const b = data.brief;
      for (const n of ['name', 'type', 'description', 'whatsapp', 'phone', 'email', 'location', 'hours', 'instagram', 'tagline', 'audience', 'goals', 'cta', 'facebook']) setVal(n, b[n]);
      setVal('extra', b.extra || b.about);
      for (const [n, keys] of [['services', ['title', 'desc']], ['products', ['name', 'price', 'desc']], ['pricing', ['name', 'price', 'desc']], ['testimonials', ['quote', 'by']], ['faqs', ['q', 'a']]]) setVal(n, toLines(b[n], keys));
      $('details.more', form).open = true;
      const vibe = VIBES.find((v) => v.toLowerCase() === String(b.vibe || '').toLowerCase());
      if (vibe) $$('[data-vibes] .chip', form).forEach((c) => c.classList.toggle('on', c.dataset.v === vibe));
      if (b.color) {
        let chip = $$('[data-colors] [data-c]', form).find((c) => c.dataset.c.toLowerCase() === b.color.toLowerCase());
        if (!chip) {
          chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'chip';
          chip.dataset.c = b.color;
          chip.textContent = b.color;
          $('[data-colors]', form).append(chip);
          bindChips(form);
        }
        $$('[data-colors] [data-c]', form).forEach((c) => c.classList.toggle('on', c === chip));
      }
      if (b.name) form.slug.value = slugify(b.name), check();
      docBrief = { about: b.about || '' };
      docStatus.className = 'doc-status ok';
      docStatus.textContent = `✓ Read ${file.name}: ${data.found.length} section${data.found.length === 1 ? '' : 's'} filled in${data.source === 'ai' ? ' (the AI picked the facts out of your document, please check them)' : ''}. Check the form below.`;
      showFollowups(data.questions);
    } catch (err) {
      docStatus.className = 'doc-status bad';
      docStatus.textContent = err.message;
    }
    e.target.value = '';
  };
  let docBrief = {};
  const FOLLOW_TARGET = { name: 'name', type: 'type', contact: 'phone', description: 'description', services: 'services', location: 'location', hours: 'hours', testimonials: 'testimonials' };
  function showFollowups(questions) {
    const box = $('[data-followups]');
    if (!questions.length) return box.classList.add('hidden');
    box.classList.remove('hidden');
    box.innerHTML = `<h3>A few things we still need</h3><p class="small muted">We will not make these up. Answer what you can, or skip them and the site simply leaves them out.</p>
      <ul>${questions.map((q) => `<li><div><b>${esc(q.question)}</b><span class="small muted"> ${esc(q.why)}</span></div><button type="button" class="btn btn-line btn-sm" data-ans="${esc(q.key)}">Answer</button></li>`).join('')}</ul>`;
    $$('[data-ans]', box).forEach((b) => (b.onclick = () => {
      if (b.dataset.ans === 'images') return $('[data-photos]', form).focus();
      const el = form.elements[FOLLOW_TARGET[b.dataset.ans]];
      if (!el) return;
      $('details.more', form).open = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }));
  }
  $('[data-photos]', form).onchange = (e) => {
    const files = [...e.target.files].slice(0, 6);
    $('[data-thumbs]', form).innerHTML = files.map((f) => `<img alt="" src="${URL.createObjectURL(f)}">`).join('');
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const brief = { ...docBrief, ...readBrief(form) };
    if (!brief.name) return ($('[data-err]').textContent = 'Tell us your business name.');
    const btn = $('button.btn-gold', form);
    btn.disabled = true;
    $('[data-err]').textContent = '';
    try {
      const photos = [...($('[data-photos]', form).files || [])].slice(0, 6);
      const logo = $('[data-logo]', form).files[0];
      let site;
      let jobId;
      if (photos.length || logo) {
        // Upload the pictures first so the team can build the site around them.
        ({ site } = await api('/sites', { method: 'POST', body: { brief, slug: slugify(form.slug.value) || undefined, deferBuild: true } }));
        btn.textContent = 'Uploading your photos…';
        brief.images = [];
        for (const f of photos) brief.images.push(await uploadAsset(site.id, f));
        if (logo) brief.logo = await uploadAsset(site.id, logo);
        ({ jobId } = await api(`/sites/${site.id}/regenerate`, { method: 'POST', body: { brief, model: chosenModel() || undefined } }));
      } else {
        ({ site, jobId } = await api('/sites', { method: 'POST', body: { brief, slug: slugify(form.slug.value) || undefined, model: chosenModel() || undefined } }));
      }
      try {
        await runJob(jobId, `Building ${brief.name}`, site.id);
      } catch (err) {
        fail(err);
      }
      location.hash = `#site/${site.id}`;
    } catch (err) {
      if (err.code === 'inactive' || err.code === 'site_limit') planNeeded(err.message);
      else $('[data-err]').textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  };
}

// ---------------- builder ----------------
const SUGGESTIONS = [
  'Make it look more premium',
  'Add a price list section',
  'Add a frequently asked questions section',
  'Make the headline shorter and punchier',
  'Use green and gold colours',
  'Add a section for opening hours',
];

async function shrinkImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 350_000) return { blob: file, name: file.name };
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const blob = await new Promise((r) => canvas.toBlob(r, type, 0.82));
    if (!blob) return { blob: file, name: file.name };
    return { blob, name: file.name.replace(/\.[^.]+$/, '') + (type === 'image/jpeg' ? '.jpg' : '.webp') };
  } catch {
    return { blob: file, name: file.name };
  }
}

async function viewBuilder(id) {
  let data;
  try {
    data = await api(`/sites/${id}`);
  } catch (e) {
    fail(e);
    location.hash = '#/';
    return;
  }
  let { site, versions } = data;
  let editing = false;
  let tab = 'design';

  app.innerHTML = `<div class="builder" data-mtab="preview">
    <div class="bbar">
      <a class="btn btn-ghost btn-sm" href="#/" data-back aria-label="Back to my websites">←</a>
      <div class="title"><b data-name></b><a data-url target="_blank" rel="noopener"></a></div>
      <span data-pill class="hide-m"></span>
      <div class="spacer"></div>
      <div class="seg hide-m" data-device role="group" aria-label="Preview size"><button data-d="desktop" class="on">Desktop</button><button data-d="tablet">Tablet</button><button data-d="phone">Phone</button></div>
      <button class="btn btn-line btn-sm" data-qr title="Open this preview on your phone">📱 <span class="hide-m">Test on my phone</span></button>
      <button class="btn btn-line btn-sm" data-edit><span class="hide-m">✎ Edit text & photos</span><span class="m-only">✎ Edit</span></button>
      <button class="btn btn-dark btn-sm" data-publish>Publish</button>
    </div>
    <div class="bmain">
      <aside class="side">
        <div class="tabs"><button data-tab="design">🎨 Design</button><button data-tab="orders">🛒 Orders</button><button data-tab="ai">✨ AI</button><button data-tab="checks">Checks</button><button data-tab="history">History</button><button data-tab="settings">Settings</button></div>
        <div class="content" data-panel></div>
      </aside>
      <section class="stage">
        <div class="editbar hidden" data-editbar><span class="dot"></span><span>Tap text to type. Tap a photo to replace it.</span>
          <button class="btn btn-ghost btn-sm" style="color:#fff" data-cancel>Cancel</button><button class="btn btn-gold btn-sm" data-save>Save</button></div>
        <div class="frame" data-frame><iframe data-iframe sandbox="allow-same-origin" title="Your site"></iframe></div>
      </section>
    </div>
    <nav class="mtabs">
      <button data-m="preview" class="on"><b>◱</b>Preview</button><button data-m="design"><b>🎨</b>Design</button><button data-m="orders"><b>🛒</b>Orders</button><button data-m="ai"><b>✨</b>AI</button>
      <button data-m="history"><b>↺</b>History</button><button data-m="settings"><b>⚙</b>Settings</button>
    </nav>
    <input type="file" accept="image/*" data-file hidden>
  </div>`;

  const root = $('.builder');
  const iframe = $('[data-iframe]');
  const panel = $('[data-panel]');
  const doc = () => iframe.contentDocument;

  function header() {
    $('[data-name]').textContent = site.name;
    const url = $('[data-url]');
    url.href = site.url;
    url.textContent = site.url.replace(/^https?:\/\//, '') + (site.status === 'published' ? ' ↗' : '');
    $('[data-pill]').innerHTML = statusPill(site);
    const pub = $('[data-publish]');
    pub.disabled = false;
    if (site.status === 'published' && !site.hasUnpublishedChanges) {
      pub.textContent = 'Live ✓';
      pub.className = 'btn btn-line btn-sm';
    } else {
      pub.textContent = site.status === 'published' ? 'Publish changes' : site.status === 'offline' ? 'Go live' : 'Publish';
      pub.className = 'btn btn-dark btn-sm';
    }
  }

  function loadPreview() {
    iframe.src = `/preview/${site.id}/?t=${Date.now()}`;
  }

  async function refresh() {
    const r = await api(`/sites/${site.id}`);
    site = r.site;
    versions = r.versions;
    header();
    renderPanel();
  }

  function setMobileTab(m) {
    root.dataset.mtab = m;
    $$('.mtabs button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
    if (m !== 'preview') {
      tab = m;
      renderPanel();
    }
  }
  $$('.mtabs button').forEach((b) => (b.onclick = () => setMobileTab(b.dataset.m)));
  $$('.side .tabs button').forEach((b) => (b.onclick = () => {
    tab = b.dataset.tab;
    renderPanel();
  }));
  $$('[data-device] button').forEach((b) => (b.onclick = () => {
    $$('[data-device] button').forEach((x) => x.classList.toggle('on', x === b));
    $('[data-frame]').classList.toggle('phone', b.dataset.d === 'phone');
    $('[data-frame]').classList.toggle('tablet', b.dataset.d === 'tablet');
  }));

  // ----- edit text & photos (in place) -----
  const editorCss = `img{cursor:pointer!important}img:hover{outline:3px dashed #ffb703!important;outline-offset:-3px}
    [data-ce]:hover{outline:1px dashed rgba(255,183,3,.9);outline-offset:3px;cursor:text}
    [data-ce]:focus{outline:2px solid #ffb703!important;outline-offset:3px}`;
  function onDocClick(e) {
    const img = e.target.closest?.('img');
    if (img) {
      e.preventDefault();
      e.stopPropagation();
      pickPhoto(img);
      return;
    }
    if (e.target.closest?.('a')) e.preventDefault();
  }
  const onInput = () => (unsaved = true);
  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && e.target.closest?.('h1,h2,h3,h4,h5,h6,a,button,li,small,span,strong,em,b,cite,label')) e.preventDefault();
  };
  // Each text block becomes its own editable box, so editing one heading can never
  // spill into the next section.
  const TEXT_TAGS = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,td,th,dt,dd,label,small,cite,a,button,span,strong,em,b';
  function markEditable(d) {
    const mark = (el) => {
      if (el.closest('[data-ce]') || !el.textContent.trim() || el.closest('script,style,svg')) return;
      el.setAttribute('contenteditable', 'true');
      el.setAttribute('data-ce', '');
    };
    d.body.querySelectorAll(TEXT_TAGS).forEach(mark);
    d.body.querySelectorAll('div,section,article,header,footer,aside,nav').forEach((el) => {
      if (el.children.length === 0) mark(el);
    });
  }
  function unmarkEditable(d) {
    d.querySelectorAll('[data-ce]').forEach((el) => {
      el.removeAttribute('contenteditable');
      el.removeAttribute('data-ce');
    });
    d.querySelectorAll('style[data-editor]').forEach((s) => s.remove());
  }
  function enterEdit() {
    const d = doc();
    if (!d?.body) return;
    setMobileTab('preview');
    const st = d.createElement('style');
    st.setAttribute('data-editor', '');
    st.textContent = editorCss;
    d.head.append(st);
    markEditable(d);
    d.addEventListener('click', onDocClick, true);
    d.addEventListener('input', onInput);
    d.addEventListener('keydown', onKey);
    editing = true;
    $('[data-editbar]').classList.remove('hidden');
    $('[data-edit]').disabled = true;
  }
  function leaveEdit() {
    const d = doc();
    if (d) {
      unmarkEditable(d);
      d.removeEventListener('click', onDocClick, true);
      d.removeEventListener('input', onInput);
      d.removeEventListener('keydown', onKey);
    }
    editing = false;
    unsaved = false;
    $('[data-editbar]').classList.add('hidden');
    $('[data-edit]').disabled = false;
  }
  function pickPhoto(img) {
    const input = $('[data-file]');
    input.value = '';
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      toast('Uploading photo…', false, 2000);
      try {
        const { blob, name } = await shrinkImage(file);
        const res = await fetch(`/api/sites/${site.id}/assets`, {
          method: 'POST',
          headers: { 'Content-Type': blob.type || 'application/octet-stream', 'X-Filename': encodeURIComponent(name) },
          body: blob,
        });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error || 'Upload failed.');
        img.src = j.path;
        img.removeAttribute('srcset');
        unsaved = true;
        toast('Photo added. Press <b>Save</b> to keep it.');
      } catch (e) {
        fail(e);
      }
    };
    input.click();
  }
  async function saveEdit() {
    const d = doc();
    unmarkEditable(d);
    const html = '<!DOCTYPE html>\n' + d.documentElement.outerHTML;
    try {
      const r = await api(`/sites/${site.id}/html`, { method: 'PUT', body: { html, note: 'Your text & photo edits' } });
      site = r.site;
      leaveEdit();
      await refresh();
      loadPreview();
      toast(site.status === 'published' ? 'Saved. Press <b>Publish changes</b> to update your live site.' : 'Saved.');
    } catch (e) {
      fail(e);
      enterEdit();
    }
  }
  $('[data-edit]').onclick = enterEdit;
  $('[data-save]').onclick = saveEdit;
  $('[data-cancel]').onclick = () => {
    if (unsaved && !confirm('Throw away your changes?')) return;
    leaveEdit();
    loadPreview();
  };
  $('[data-back]').onclick = (e) => {
    if (unsaved && !confirm('You have unsaved changes. Leave anyway?')) e.preventDefault();
  };

  // ----- publish -----
  async function publish() {
    if (editing) return toast('Save or cancel your edits first.', true);
    if (site.status === 'published' && !site.hasUnpublishedChanges) {
      return shareModal();
    }
    try {
      const r = await api(`/sites/${site.id}/publish`, { method: 'POST' });
      site = r.site;
      header();
      renderPanel();
      shareModal(true);
    } catch (e) {
      if (e.code === 'inactive') planNeeded(e.message);
      else fail(e);
    }
  }
  function shareModal(fresh = false) {
    const wa = `https://wa.me/?text=${encodeURIComponent(`Check out our website: ${site.url}`)}`;
    modal(`<h2>${fresh ? '🎉 You’re live!' : 'Your website is live'}</h2>
      <p class="muted">Anyone can visit it at:</p>
      <a class="btn btn-line" href="${esc(site.url)}" target="_blank" rel="noopener" style="white-space:normal">${esc(site.url.replace(/^https?:\/\//, ''))} ↗</a>
      <p class="small muted">Put this link in your WhatsApp status, Instagram bio and Google Business profile.</p>
      <div class="actions"><button class="btn btn-ghost" data-copy>Copy link</button><a class="btn btn-line" href="${wa}" target="_blank" rel="noopener">Share on WhatsApp</a><button class="btn btn-dark" data-close>Done</button></div>`,
      (m) => {
        $('[data-copy]', m).onclick = async () => {
          try {
            await navigator.clipboard.writeText(site.url);
            toast('Link copied.');
          } catch {
            prompt('Copy your link:', site.url);
          }
        };
      });
  }
  $('[data-publish]').onclick = publish;

  // ----- side panels -----
  function renderPanel() {
    $$('.side .tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    if (tab === 'checks') return renderChecks();
    if (tab === 'history') return renderHistory();
    if (tab === 'settings') return renderSettings();
    if (tab === 'design') return renderDesign();
    if (tab === 'orders') return renderOrders();
    return renderAI();
  }

  // ----- online orders -----
  const waNumber = (p) => { let d = String(p || '').replace(/\D/g, ''); if (d.length === 7) d = '1876' + d; else if (d.length === 10 && d.startsWith('876')) d = '1' + d; return d; };
  const fmt = (cur, n) => `${cur}${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  async function renderOrders(filter = 'open') {
    panel.innerHTML = '<p class="muted small">Loading orders…</p>';
    let shop, data;
    try {
      [shop, data] = await Promise.all([api(`/sites/${site.id}/shop`), api(`/sites/${site.id}/orders`)]);
    } catch (e) {
      panel.innerHTML = `<p class="error-text">${esc(e.message)}</p>`;
      return;
    }
    if (tab !== 'orders') return;
    const o = shop.ordering;
    const cur = data.currency;
    const label = Object.fromEntries(data.statuses);
    const shown = data.orders.filter((x) => filter === 'all' || (filter === 'open' ? !['completed', 'cancelled'].includes(x.status) : x.status === filter));
    const sm = data.summary;
    const orderCard = (x) => {
      const msg = `Hi ${x.name.split(' ')[0]}, this is ${site.name} about your order ${x.ref}.`;
      return `<article class="ocard st-${x.status}" data-oid="${x.id}">
        <header><b>${esc(x.ref)}</b><span>${esc(x.name)}</span><span class="small muted">${timeAgo(x.createdAt)}</span></header>
        <ul>${x.items.map((l) => `<li>${l.qty} × ${esc(l.name)}</li>`).join('')}</ul>
        <p><b>${x.items.some((l) => !l.price) ? (x.total ? `${esc(fmt(x.currency || cur, x.total))} + price to confirm` : 'Price to confirm') : esc(fmt(x.currency || cur, x.total))}</b> ·${x.fulfilment === 'delivery' ? `Delivery: ${esc(x.address || '')}` : 'Pickup'}${x.wanted ? ` · Wanted: ${esc(x.wanted)}` : ''}</p>
        ${x.notes ? `<p class="small">“${esc(x.notes)}”</p>` : ''}
        <div class="row"><select class="input" data-status aria-label="Status of ${esc(x.ref)}">${data.statuses.map(([k, v]) => `<option value="${k}" ${k === x.status ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
          <a class="btn btn-line btn-sm" href="https://wa.me/${waNumber(x.phone)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a>
          <a class="btn btn-ghost btn-sm" href="tel:${esc(x.phone.replace(/[^\d+]/g, ''))}">Call</a></div>
      </article>`;
    };
    const itemRow = (it = {}) => `<div class="irow" data-item="${esc(it.id || '')}">
      <input class="input" data-f="name" placeholder="Item, e.g. Strawberry cheesecake loaf" value="${esc(it.name || '')}" maxlength="80" aria-label="Item name">
      <input class="input" data-f="price" placeholder="Price" value="${it.price || ''}" inputmode="decimal" aria-label="Price">
      <input class="input" data-f="desc" placeholder="Short description (size, flavours)" value="${esc(it.desc || '')}" maxlength="200" aria-label="Description">
      <label class="small"><input type="checkbox" data-f="soldOut" ${it.soldOut ? 'checked' : ''}> Sold out</label>
      <button type="button" class="btn btn-ghost btn-sm" data-rm aria-label="Remove item">✕</button></div>`;
    const p = o.payment || {};
    panel.innerHTML = `
      <div class="stack">
        <div class="ostats"><div><b>${sm.counts.new || 0}</b><span>New</span></div><div><b>${sm.counts.awaiting_payment || 0}</b><span>Waiting for payment</span></div>
          <div><b>${esc(fmt(cur, sm.unpaid))}</b><span>Not paid yet</span></div><div><b>${esc(fmt(cur, sm.paid))}</b><span>Paid</span></div></div>
        ${sm.toMake.length ? `<div class="tomake"><b>Still to make</b> ${sm.toMake.map((m) => `<span>${m.qty} × ${esc(m.name)}</span>`).join('')}</div>` : ''}
        <div class="row"><select class="input" data-filter aria-label="Show orders">
          ${[['open', 'Open orders'], ['all', 'All orders'], ...data.statuses].map(([k, v]) => `<option value="${k}" ${k === filter ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
          ${data.orders.length ? `<a class="btn btn-line btn-sm" href="/api/sites/${site.id}/orders.csv" download>⬇ Spreadsheet</a>` : ''}</div>
        <div class="olist">${shown.map(orderCard).join('') || `<p class="small muted">${data.orders.length ? 'No orders here.' : o.enabled ? 'No orders yet. Share your website link to get the first one.' : 'Switch on online ordering below to start taking orders on your website.'}</p>`}</div>
      </div>
      <details class="more" ${o.enabled ? '' : 'open'}><summary>Order form settings</summary>
        <form class="stack" data-shop>
          <label class="check"><input type="checkbox" name="enabled" ${o.enabled ? 'checked' : ''}> <b>Take orders on my website</b></label>
          <label class="field">Heading<input class="input" name="heading" value="${esc(o.heading)}" maxlength="80"></label>
          <label class="field">Short introduction<textarea class="input" name="intro" maxlength="400" placeholder="e.g. Order your Christmas desserts early. Freshly made to order.">${esc(o.intro)}</textarea></label>
          <label class="field">Deadline or badge <input class="input" name="deadline" value="${esc(o.deadline)}" maxlength="120" placeholder="e.g. Order by 20 December"></label>
          <div class="section-title">Menu</div>
          <div class="items" data-items>${(o.items.length ? o.items : [{}]).map(itemRow).join('')}</div>
          <button type="button" class="btn btn-line btn-sm" data-add>+ Add item</button>
          <div class="row2"><label class="field">Currency<input class="input" name="currency" value="${esc(o.currency)}" maxlength="6"></label>
            <label class="field">Most of one item per order<input class="input" name="maxPerItem" value="${o.maxPerItem}" inputmode="numeric"></label></div>
          <label class="field">Pickup or delivery<select class="input" name="fulfilment">${[['pickup', 'Pickup only'], ['delivery', 'Delivery only'], ['both', 'Pickup or delivery']].map(([k, v]) => `<option value="${k}" ${k === o.fulfilment ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label class="field">Pickup details<input class="input" name="pickupNote" value="${esc(o.pickupNote)}" maxlength="200" placeholder="e.g. Mandeville, Saturdays 10am–4pm"></label>
          <label class="field">Delivery details<input class="input" name="deliveryNote" value="${esc(o.deliveryNote)}" maxlength="200" placeholder="e.g. Mandeville area, J$1,000"></label>
          <div class="section-title">How customers pay</div>
          <p class="small muted">Shown only after someone orders, with their order reference. Leave the account number empty to send payment details yourself on WhatsApp.</p>
          <div class="row2"><label class="field">Bank<input class="input" name="bank" value="${esc(p.bank || '')}" maxlength="80"></label>
            <label class="field">Account type<input class="input" name="accountType" value="${esc(p.accountType || '')}" maxlength="40" placeholder="e.g. Savings"></label></div>
          <label class="field">Account name<input class="input" name="accountName" value="${esc(p.accountName || '')}" maxlength="80"></label>
          <div class="row2"><label class="field">Account number<input class="input" name="accountNumber" value="${esc(p.accountNumber || '')}" maxlength="40" autocomplete="off"></label>
            <label class="field">Branch<input class="input" name="branch" value="${esc(p.branch || '')}" maxlength="80"></label></div>
          <label class="field">Payment note<input class="input" name="payNote" value="${esc(p.note || '')}" maxlength="300" placeholder="e.g. 50% deposit confirms your order. Cash on pickup also accepted."></label>
          <button class="btn btn-dark">Save order form</button>
          <p class="small muted">Saving updates your draft. Press <b>Publish changes</b> to put it on your live site. Customers' orders arrive here, and they're asked to send proof of payment to your WhatsApp${shop.whatsapp ? ` (${esc(shop.whatsapp)})` : ' (add a WhatsApp number in Settings → Business details)'}.</p>
        </form>
      </details>`;

    $('[data-filter]', panel).onchange = (e) => renderOrders(e.target.value);
    $$('[data-status]', panel).forEach((sel) => (sel.onchange = async () => {
      const id = sel.closest('[data-oid]').dataset.oid;
      try {
        await api(`/sites/${site.id}/orders/${id}`, { method: 'PATCH', body: { status: sel.value } });
        toast(`Marked as ${label[sel.value]}.`, false, 1800);
        renderOrders(filter);
      } catch (e) { fail(e); }
    }));
    const items = $('[data-items]', panel);
    const bindRows = () => $$('[data-rm]', items).forEach((b) => (b.onclick = () => { b.closest('.irow').remove(); if (!items.children.length) { items.insertAdjacentHTML('beforeend', itemRow()); bindRows(); } }));
    bindRows();
    $('[data-add]', panel).onclick = () => { items.insertAdjacentHTML('beforeend', itemRow()); bindRows(); items.lastElementChild.querySelector('input').focus(); };
    const f = $('[data-shop]', panel);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (editing) return toast('Save or cancel your text edits first.', true);
      const ordering = {
        enabled: f.enabled.checked, heading: f.heading.value, intro: f.intro.value, deadline: f.deadline.value, fulfilment: f.fulfilment.value,
        pickupNote: f.pickupNote.value, deliveryNote: f.deliveryNote.value, currency: f.currency.value, maxPerItem: f.maxPerItem.value,
        items: $$('.irow', items).map((r) => ({ id: r.dataset.item, name: $('[data-f=name]', r).value, price: $('[data-f=price]', r).value, desc: $('[data-f=desc]', r).value, soldOut: $('[data-f=soldOut]', r).checked })).filter((i) => i.name.trim()),
        payment: { bank: f.bank.value, accountType: f.accountType.value, accountName: f.accountName.value, accountNumber: f.accountNumber.value, branch: f.branch.value, note: f.payNote.value },
      };
      try {
        await api(`/sites/${site.id}/shop`, { method: 'PUT', body: { ordering } });
        await refresh();
        loadPreview();
        toast(site.status === 'published' ? 'Saved. Press <b>Publish changes</b> to update your live site.' : 'Order form saved.');
      } catch (err) { fail(err); }
    };
  }

  // ----- design: instant changes, no AI -----
  const SWATCHES = ['#2563eb', '#0f766e', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#be185d', '#7c3aed', '#111827'];
  async function renderDesign() {
    panel.innerHTML = '<p class="muted small">Loading your design…</p>';
    let r;
    try {
      r = await api(`/sites/${site.id}/design`);
    } catch (e) {
      panel.innerHTML = `<p class="error-text">${esc(e.message)}</p>`;
      return;
    }
    if (tab !== 'design') return;
    const d = r.design;
    if (!document.querySelector('link[data-dfonts]')) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.dataset.dfonts = '';
      l.href = `https://fonts.googleapis.com/css2?${r.directions.map((x) => x.fonts).join('&')}&display=swap`;
      document.head.append(l);
    }
    const download = `<div class="stack"><div class="section-title">Take it with you</div>
      <a class="btn btn-line" href="/api/sites/${site.id}/export.zip" download>⬇ Download website (ZIP)</a>
      <p class="small muted">Plain HTML and your photos. Works on any web host, or open it on your computer.</p></div>`;
    if (!d.supported) {
      panel.innerHTML = `<div class="notice">This page was made before the designer existed, so style and layout can't be changed here. Use <b>Settings → Redesign</b> to rebuild it, then come back.</div>${download}`;
      return;
    }
    const secs = d.sections;
    panel.innerHTML = `
      <p class="muted small">Changes apply straight away and cost nothing. Your own text and photo edits are kept. Every change is saved in History.</p>
      <div class="stack"><div class="section-title">Style</div>
        <div class="dirs">${r.directions.map((x) => `<button type="button" class="dir ${x.key === d.direction ? 'on' : ''}" data-dir="${x.key}" aria-pressed="${x.key === d.direction}">
          <span class="aa" style="font-family:'${esc(x.head)}',serif">Aa</span><b>${esc(x.label)}</b><small>${esc(x.hint)}</small></button>`).join('')}</div></div>
      <div class="stack"><div class="section-title">Brand colour</div>
        <div class="swatches">${SWATCHES.map((c) => `<button type="button" class="sw ${c === d.color ? 'on' : ''}" style="background:${c}" data-color="${c}" aria-label="Colour ${c}"></button>`).join('')}
          <label class="sw custom ${SWATCHES.includes(d.color) ? '' : 'on'}" title="Pick any colour"${SWATCHES.includes(d.color) ? '' : ` style="background:${esc(d.color)}"`}><input type="color" value="${esc(/^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#2563eb')}" data-colorpick aria-label="Pick any colour">+</label></div></div>
      <div class="stack"><div class="section-title">Background</div>
        <div class="seg tones">${r.tones.map((t) => `<button type="button" class="${t.key === d.tone ? 'on' : ''}" data-tone="${t.key}"><i style="background:${t.bg};border-color:${t.ink}"></i>${esc(t.label)}</button>`).join('')}</div></div>
      <div class="stack"><div class="section-title">Sections</div>
        <p class="small muted">Move sections up or down, or hide the ones you don't need. Hidden sections are kept, so you can bring them back.</p>
        <ol class="secs">${secs.map((x, i) => `<li class="${x.hidden ? 'off' : ''}"><span>${esc(x.label)}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(x.label)} up">↑</button>
          <button type="button" class="btn btn-ghost btn-sm" data-down="${i}" ${i === secs.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(x.label)} down">↓</button>
          <button type="button" class="btn btn-line btn-sm" data-vis="${i}">${x.hidden ? 'Show' : 'Hide'}</button></li>`).join('')}</ol></div>
      <div class="stack"><div class="section-title">Language</div>
        ${ME.aiEnabled ? `<div class="row"><select class="input" data-lang>${r.languages.map((l) => `<option>${esc(l)}</option>`).join('')}</select>
          <button type="button" class="btn btn-dark" data-translate>Translate</button></div>
          <p class="small muted">The AI translates every word on the page (names, prices and phone numbers stay as they are). Uses 1 AI change. Read it through before publishing.</p>`
        : '<p class="small muted">To write your site in another language, use <b>✎ Edit</b> and type your own words. AI translation turns on once AI is set up.</p>'}</div>
      ${download}`;

    const apply = async (body, msg) => {
      if (editing) return toast('Save or cancel your text edits first.', true);
      panel.classList.add('busy');
      try {
        const res = await api(`/sites/${site.id}/design`, { method: 'POST', body });
        if (!res.unchanged) {
          await refresh();
          loadPreview();
          toast(msg || 'Updated.', false, 1800);
        } else renderDesign();
      } catch (e) {
        fail(e);
      } finally {
        panel.classList.remove('busy');
      }
    };
    $$('[data-dir]', panel).forEach((b) => (b.onclick = () => apply({ direction: b.dataset.dir }, `Style: ${b.querySelector('b').textContent}`)));
    $$('[data-color]', panel).forEach((b) => (b.onclick = () => apply({ color: b.dataset.color }, 'Colour updated.')));
    $('[data-colorpick]', panel).onchange = (e) => apply({ color: e.target.value }, 'Colour updated.');
    $$('[data-tone]', panel).forEach((b) => (b.onclick = () => apply({ tone: b.dataset.tone }, 'Background updated.')));
    const layout = (list) => apply({ order: list.map((x) => x.id), hidden: list.filter((x) => x.hidden).map((x) => x.id) }, 'Layout updated.');
    const move = (i, j) => { const list = secs.slice(); [list[i], list[j]] = [list[j], list[i]]; layout(list); };
    $$('[data-up]', panel).forEach((b) => (b.onclick = () => move(+b.dataset.up, +b.dataset.up - 1)));
    $$('[data-down]', panel).forEach((b) => (b.onclick = () => move(+b.dataset.down, +b.dataset.down + 1)));
    $$('[data-vis]', panel).forEach((b) => (b.onclick = () => layout(secs.map((x, i) => (i === +b.dataset.vis ? { ...x, hidden: !x.hidden } : x)))));
    $('[data-translate]', panel)?.addEventListener('click', async () => {
      const language = $('[data-lang]', panel).value;
      if (editing) return toast('Save or cancel your text edits first.', true);
      if (!confirm(`Translate every word on your site into ${language}? Your current version stays in History.`)) return;
      try {
        const { jobId } = await api(`/sites/${site.id}/translate`, { method: 'POST', body: { language, model: chosenModel() || undefined } });
        const job = await runJob(jobId, `Translating into ${language}`, site.id);
        await loadMe();
        await refresh();
        loadPreview();
        toast(esc(job.message || 'Translated.'), false, 6000);
      } catch (e) {
        if (e.code === 'inactive' || e.code === 'ai_limit') planNeeded(e.message);
        else fail(e);
      }
    });
  }

  async function renderChecks() {
    panel.innerHTML = '<p class="muted small">Checking your page…</p>';
    try {
      const { report } = await api(`/sites/${site.id}/checks`);
      const names = { seo: 'Search engines', qa: 'Quality', responsive: 'Phones and tablets' };
      panel.innerHTML = `<p class="muted small">These checks read your page's code. They catch structure problems, not everything a phone shows, so also use <b>Test on my phone</b>.</p>` +
        Object.entries(report).map(([k, r]) => `<div class="checks"><h3>${names[k]} <span class="pill ${r.failed.length ? 'offline' : 'live'}">${r.failed.length ? r.failed.length + ' to fix' : 'all good'}</span></h3>
          <ul>${r.failed.map((f) => `<li class="bad">✗ ${esc(f)}</li>`).join('')}${r.passed.map((p) => `<li>✓ ${esc(p)}</li>`).join('')}</ul></div>`).join('');
    } catch (e) {
      panel.innerHTML = `<p class="error-text">${esc(e.message)}</p>`;
    }
  }

  async function showQr() {
    const close = modal('<h2>Test on your phone</h2><p class="muted" data-qr-body>Making your link…</p>');
    try {
      const r = await api(`/sites/${site.id}/share`);
      const ov = $('[data-qr-body]');
      ov.outerHTML = `<div class="qrbox"><div class="qrimg">${r.qrSvg}</div>
        <div><p>Point your phone's camera at the code. You'll see your site exactly as visitors do, on your own screen.</p>
        <p class="small muted">The link works for ${r.expiresInHours} hours, needs no login and can only show this one draft. Make a new code any time.</p>
        <input class="input" readonly value="${esc(r.url)}" data-qr-url onfocus="this.select()">
        ${r.reachable ? '' : '<p class="notice">This address (localhost or a private network) only works on this computer. A phone can only open it once the site is online, or on the same Wi-Fi using this computer\'s network address.</p>'}
        <div class="actions"><button class="btn btn-line btn-sm" data-copy>Copy link</button><button class="btn btn-dark btn-sm" data-close>Done</button></div></div></div>
        <details class="more"><summary>What to check on your phone</summary><ul class="small">
          <li>The menu button opens and closes, and each link jumps to its section</li><li>The top slideshow fades through photos without jumping</li>
          <li>Text is easy to read without zooming, and buttons are easy to tap</li><li>Price tables are readable (each row becomes its own card)</li>
          <li>The contact form opens your email app with the message ready</li><li>The page does not slide sideways, and sections are not cramped</li></ul></details>`;
      $('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(r.url); toast('Link copied.'); } catch { $('[data-qr-url]').select(); } };
    } catch (e) {
      close();
      fail(e);
    }
  }
  $('[data-qr]').onclick = showQr;

  async function renderAI() {
    const L = ME.limits;
    const models = await loadModels();
    panel.innerHTML = `
      ${ME.aiEnabled ? '' : `<div class="notice">AI changes aren’t switched on yet. Use <b>✎ Edit</b> to change words and photos directly on your site.</div>`}
      <form class="ask stack" data-ask>
        <label class="field">What would you like to change?
          <textarea class="input" name="instruction" maxlength="2000" placeholder="e.g. Add a price list: haircut $1500, beard trim $800, kids cut $1000" ${ME.aiEnabled ? '' : 'disabled'}></textarea></label>
        ${modelPicker(models)}
        <button class="btn btn-dark" ${ME.aiEnabled ? '' : 'disabled'}>✨ Make the change</button>
        ${ME.aiEnabled ? `<p class="small muted">${L.aiUsed} of ${L.aiPerMonth} AI changes used this month</p>` : ''}
      </form>
      <div><p class="small muted" style="margin-bottom:8px">Ideas</p>
        <div class="suggest">${SUGGESTIONS.map((s) => `<button type="button">${esc(s)}</button>`).join('')}</div></div>
      <div><p class="small muted" style="margin-bottom:8px">Recent changes</p>
        <div class="feed">${versions.slice(0, 5).map((v) => `<div class="item"><span>${esc(v.note || 'Change')}</span><span class="small muted">${timeAgo(v.created_at)}</span></div>`).join('') || '<p class="small muted">Nothing yet.</p>'}</div></div>`;
    const form = $('[data-ask]', panel);
    bindModel(form);
    $$('.suggest button', panel).forEach((b) => (b.onclick = () => {
      form.instruction.value = b.textContent;
      form.instruction.focus();
    }));
    form.onsubmit = async (e) => {
      e.preventDefault();
      const instruction = form.instruction.value.trim();
      if (!instruction) return form.instruction.focus();
      if (editing) return toast('Save or cancel your edits first.', true);
      try {
        const { jobId } = await api(`/sites/${site.id}/ai-edit`, { method: 'POST', body: { instruction, model: chosenModel() || undefined } });
        const job = await runJob(jobId, 'Making your change', site.id);
        await loadMe();
        await refresh();
        loadPreview();
        setMobileTab('preview');
        toast(`✨ ${esc(job.message || 'Done')}`, false, 6000);
      } catch (err) {
        if (err.code === 'inactive' || err.code === 'ai_limit') planNeeded(err.message);
        else fail(err);
      }
    };
  }

  function renderHistory() {
    panel.innerHTML = `
      <p class="muted small">Every change is saved here. Restore any version — your current one stays in the list too.</p>
      <div class="versions">${versions.map((v, i) => `
        <div class="item"><div><div>${esc(v.note || 'Change')}</div><div class="when">${timeAgo(v.created_at)}</div></div>
          ${i === 0 ? '<span class="pill draft">Current</span>' : `<button class="btn btn-line btn-sm" data-restore="${v.id}">Restore</button>`}</div>`).join('') || '<p class="small muted">No history yet.</p>'}
      </div>`;
    $$('[data-restore]', panel).forEach((b) => (b.onclick = async () => {
      if (editing) return toast('Save or cancel your edits first.', true);
      try {
        const r = await api(`/sites/${site.id}/restore/${b.dataset.restore}`, { method: 'POST' });
        site = r.site;
        await refresh();
        loadPreview();
        toast('Restored. Press Publish to put it live.');
      } catch (e) {
        fail(e);
      }
    }));
  }

  // The owner's assistant: a private link that chats through the questions; answers fill in the site.
  async function renderIntake(box) {
    let data;
    try {
      data = await api(`/sites/${site.id}/intake`);
    } catch (err) {
      box.innerHTML = `<div class="section-title">Questions for the owner</div><p class="small muted">${esc(err.message)}</p>`;
      return;
    }
    const it = data.intake;
    const create = async (questions) => {
      try {
        await api(`/sites/${site.id}/intake`, { method: 'POST', body: questions ? { questions } : {} });
        toast('Assistant link ready.');
        renderIntake(box);
      } catch (err) {
        fail(err);
      }
    };
    if (!it) {
      box.innerHTML = `<div class="section-title">Questions for the owner</div>
        <p class="small muted">Send the business owner a private link. A friendly assistant asks ${data.suggested.length} question${data.suggested.length === 1 ? '' : 's'} one at a time on their phone (prices, delivery, about them), and the answers go straight into this site.</p>
        <button class="btn btn-dark" data-make ${data.suggested.length ? '' : 'disabled'}>Create assistant link</button>`;
      $('[data-make]', box).onclick = () => create();
      return;
    }
    const done = it.items.filter((x) => x.answer).length;
    const msg = `Hi! Here is your website assistant. It asks a few quick questions and your answers go straight into your website: ${it.url}`;
    box.innerHTML = `<div class="section-title">Questions for the owner</div>
      <p class="small muted">${done} of ${it.items.length} answered${it.answeredAt ? ` · last answer ${timeAgo(it.answeredAt)}` : ''}. The link works for 60 days.</p>
      ${it.local ? '<p class="small muted">This server runs on localhost, so the link only opens on this computer.</p>' : ''}
      <input class="input" readonly value="${esc(it.url)}" aria-label="Assistant link" data-url>
      <div class="row"><button class="btn btn-line btn-sm" data-copy>Copy link</button>
        <a class="btn btn-line btn-sm" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Send on WhatsApp</a>
        <a class="btn btn-line btn-sm" href="${esc(it.url)}" target="_blank" rel="noopener">Open</a></div>
      <ol class="qa">${it.items.map((x) => `<li class="${x.answer ? 'yes' : ''}"><b>${esc(x.ask)}</b><span>${x.answer ? esc(x.answer) : '<i class="muted">Not answered yet</i>'}</span></li>`).join('')}</ol>
      <button class="btn btn-line btn-sm" data-reset style="justify-self:start">Replace with suggested questions</button>`;
    $('[data-copy]', box).onclick = async () => {
      try {
        await navigator.clipboard.writeText(it.url);
        toast('Link copied.');
      } catch {
        $('[data-url]', box).select();
      }
    };
    $('[data-reset]', box).onclick = () => {
      if (confirm('Replace the current questions with ones worked out from what the site is still missing? Answers to matching questions are kept.')) create();
    };
  }

  function renderSettings() {
    const live = site.status === 'published';
    panel.innerHTML = `
      <form class="stack" data-basic>
        <label class="field">Site name<input class="input" name="name" value="${esc(site.name)}" maxlength="80"></label>
        <label class="field">Web address
          <div class="slug-field"><input name="slug" value="${esc(site.slug)}" autocapitalize="off" spellcheck="false"><span>.${esc(ME.siteDomain)}</span></div></label>
        <p class="slug-status" data-slug-status></p>
        <button class="btn btn-dark">Save</button>
      </form>
      <div class="stack">
        <div class="section-title">Visibility</div>
        <p class="muted small">${live ? 'Your site is online for everyone.' : site.status === 'offline' ? 'Your site is offline. Visitors see a “back soon” page.' : 'Your site is a draft — only you can see it.'}</p>
        ${live ? `<button class="btn btn-line" data-offline>Take site offline</button>` : `<button class="btn btn-dark" data-golive>${site.status === 'offline' ? 'Put site back online' : 'Publish site'}</button>`}
        <p class="small muted">Also reachable at <a href="${esc(site.pathUrl)}" target="_blank" rel="noopener">${esc(location.host + site.pathUrl)}</a></p>
      </div>
      <div class="stack" data-intake><div class="section-title">Questions for the owner</div><p class="muted small">Loading…</p></div>
      <details class="more"><summary>Business details & redesign</summary>
        <form class="stack" data-brief>
          ${briefFields(site.brief)}
          <button class="btn btn-dark" type="submit">Save details</button>
          ${ME.aiEnabled ? `<button class="btn btn-line" type="button" data-rebuild>✨ Redesign with AI</button>
          <p class="small muted">Redesign creates a brand-new design from these details. Your current version stays in History.</p>` : ''}
        </form>
      </details>
      <div class="danger"><b>Delete website</b><p class="small muted">Removes the site and its photos for good.</p>
        <button class="btn btn-line btn-sm" style="color:var(--red);justify-self:start" data-delete>Delete…</button></div>`;

    renderIntake($('[data-intake]', panel));
    const basic = $('[data-basic]', panel);
    bindSlug(basic.slug, $('[data-slug-status]', panel), site.slug);
    basic.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api(`/sites/${site.id}`, { method: 'PATCH', body: { name: basic.name.value, slug: slugify(basic.slug.value) } });
        site = r.site;
        header();
        toast('Saved.');
        renderSettings();
      } catch (err) {
        fail(err);
      }
    };
    $('[data-offline]', panel)?.addEventListener('click', async () => {
      if (!confirm('Take your site offline? Visitors will see a “back soon” page until you publish again.')) return;
      try {
        site = (await api(`/sites/${site.id}/unpublish`, { method: 'POST' })).site;
        header();
        renderSettings();
        toast('Your site is offline.');
      } catch (err) {
        fail(err);
      }
    });
    $('[data-golive]', panel)?.addEventListener('click', publish);
    const bf = $('[data-brief]', panel);
    bindChips(bf);
    bf.onsubmit = async (e) => {
      e.preventDefault();
      try {
        site = (await api(`/sites/${site.id}`, { method: 'PATCH', body: { brief: readBrief(bf) } })).site;
        toast('Details saved.');
      } catch (err) {
        fail(err);
      }
    };
    $('[data-rebuild]', panel)?.addEventListener('click', async () => {
      if (!confirm('Create a brand-new design? Your current version stays in History.')) return;
      try {
        const { jobId } = await api(`/sites/${site.id}/regenerate`, { method: 'POST', body: { brief: readBrief(bf), model: chosenModel() || undefined } });
        await runJob(jobId, 'Redesigning your site', site.id);
        await loadMe();
        await refresh();
        loadPreview();
        setMobileTab('preview');
      } catch (err) {
        if (err.code === 'inactive' || err.code === 'ai_limit') planNeeded(err.message);
        else fail(err);
      }
    });
    $('[data-delete]', panel).onclick = () =>
      modal(`<h2>Delete ${esc(site.name)}?</h2><p class="muted">This removes the website and all its photos for good. Type <b>${esc(site.slug)}</b> to confirm.</p>
        <input class="input" data-confirm autocapitalize="off"><div class="actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-red" data-yes>Delete forever</button></div>`,
      (m, close) => {
        $('[data-yes]', m).onclick = async () => {
          try {
            await fetch(`/api/sites/${site.id}`, {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ confirm: $('[data-confirm]', m).value.trim() }),
            }).then(async (r) => {
              if (!r.ok) throw new Error((await r.json()).error);
            });
            close();
            toast('Website deleted.');
            location.hash = '#/';
          } catch (err) {
            fail(err);
          }
        };
      });
  }

  header();
  renderPanel();
  if (site.hasContent) loadPreview();
  else {
    iframe.srcdoc = '<p style="font-family:sans-serif;padding:2rem;color:#666">Your site is still being built. Refresh in a moment.</p>';
  }
}

// ---------------- billing ----------------
function viewBilling() {
  const a = ME.account;
  const cur =
    a.reason === 'admin' ? 'You’re an admin — everything is unlocked.'
    : a.reason === 'trial' ? `You’re on the free trial (${daysLeft(a.until)} days left).`
    : a.reason === 'subscription' ? `You’re on the <b>${esc(ME.plans.find((p) => p.id === a.plan)?.name || a.plan)}</b> plan${a.until ? ` · ${a.status === 'cancelled' ? 'ends' : 'renews'} ${fmtDate(a.until)}` : ''}.`
    : a.reason === 'manual' ? `You’re on the <b>${esc(ME.plans.find((p) => p.id === a.plan)?.name || a.plan)}</b> plan, paid until ${fmtDate(a.until)}.`
    : 'You don’t have an active plan, so your websites are offline.';
  const money = (n) => `$${n}`;
  app.innerHTML = shell('billing', `
    ${accountBanner()}
    <div class="page-head"><div><h1>Plan & billing</h1><p class="muted">${cur}</p></div>
      ${ME.user.portalUrl ? `<a class="btn btn-line" href="${esc(ME.user.portalUrl)}" target="_blank" rel="noopener">Manage subscription / cancel ↗</a>` : ''}</div>
    ${ME.plans.every((p) => p.checkout) ? '' : '<div class="notice"><b>Online card payment is not switched on yet.</b> Nothing is charged on this page. Choosing a plan sends us a request, and your plan is turned on by hand once payment is arranged (bank transfer, WiPay or cash).</div>'}
    <div class="plans">
      ${ME.plans.map((p) => {
        const current = (a.reason === 'subscription' || a.reason === 'manual') && a.plan === p.id;
        return `<div class="card plan featured">
          <div style="display:flex;justify-content:space-between;align-items:center"><h2>${esc(p.name)}</h2>${p.checkout ? '' : '<span class="pill draft">Pay by arrangement</span>'}</div>
          <div class="price">${money(p.price)}<small> / month</small></div>
          <ul>${p.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
          ${current ? '<button class="btn btn-line" disabled>Current plan</button>' : `<button class="btn btn-gold" data-plan="${p.id}">${p.checkout ? `Choose ${esc(p.name)}` : `Request ${esc(p.name)}`}</button>`}
        </div>`;
      }).join('')}
    </div>
    ${ME.contact?.whatsapp || ME.contact?.email ? `<p class="muted small" style="margin-top:22px">Prefer to pay by bank transfer or WiPay? ${contactLinks('Hi, I’d like to pay for my website plan. My account email is ' + ME.user.email)}</p>` : ''}
  `);
  bindShell();
  $$('[data-plan]').forEach((b) => (b.onclick = async () => {
    try {
      const r = await api(`/billing/checkout/${b.dataset.plan}`);
      if (r.url) return (location.href = r.url);
      modal(`<h2>Almost there</h2><p class="muted">${esc(r.message)}</p><p>${contactLinks(`Hi, I’d like the ${b.dataset.plan} plan. My account email is ${ME.user.email}`) || ''}</p>
        <div class="actions"><button class="btn btn-dark" data-close>OK</button></div>`);
    } catch (e) {
      fail(e);
    }
  }));
}

function contactLinks(text) {
  const c = ME.contact || {};
  const parts = [];
  if (c.whatsapp) parts.push(`<a href="https://wa.me/${c.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">WhatsApp us</a>`);
  if (c.email) parts.push(`<a href="mailto:${esc(c.email)}?subject=${encodeURIComponent('Website plan')}&body=${encodeURIComponent(text)}">email us</a>`);
  return parts.join(' or ');
}
