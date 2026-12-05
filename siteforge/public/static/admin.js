// Owner admin panel.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = (t) => (t ? new Date(t).toISOString().slice(0, 10) : '');
const nice = (t) => (t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');

function toast(msg, bad = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.innerHTML = msg;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 5000);
}

async function api(path, body) {
  const res = await fetch('/api/admin' + path, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : {});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function stateLabel(c) {
  const s = c.state;
  if (c.isAdmin) return '<span class="pill draft">Admin</span>';
  if (s.reason === 'suspended') return `<span class="pill offline">Suspended</span><br><span class="muted small">${esc(c.suspendedReason)}</span>`;
  if (s.reason === 'subscription') return `<span class="pill live">Paying · card${s.status === 'past_due' ? ' (past due)' : ''}</span>`;
  if (s.reason === 'manual') return `<span class="pill live">Paying · manual</span>`;
  if (s.reason === 'trial') return `<span class="pill changes">Trial · ends ${nice(s.until)}</span>`;
  return '<span class="pill offline">Inactive</span>';
}

async function load() {
  const { totals, clients, sites, plans, aiFailures, payments } = await api('/overview');
  $('#stats').innerHTML = [
    [`$${totals.mrr}`, 'Monthly revenue'],
    [totals.paying, 'Paying clients'],
    [totals.trials, 'On free trial'],
    [totals.inactive, 'Inactive'],
    [totals.liveSites, 'Live websites'],
    [totals.aiCalls, 'AI runs this month'],
    [totals.suspended, 'Suspended'],
    [totals.aiFailures24h, 'AI failures, last 24h'],
  ].map(([v, l]) => `<div class="card stat"><b>${v}</b><span>${l}</span></div>`).join('');

  $('#clients').innerHTML = `<thead><tr><th>Client</th><th>Status</th><th>Plan</th><th>Paid until</th><th>Sites</th><th>Joined</th><th></th></tr></thead><tbody>
    ${clients.map((c) => `<tr data-id="${c.id}">
      <td><b>${esc(c.name || '—')}</b><br><span class="muted small">${esc(c.email)}</span></td>
      <td>${stateLabel(c)}</td>
      <td><select class="input" data-plan>${['trial', 'starter'].map((p) => `<option value="${p}" ${c.plan === p ? 'selected' : ''}>${esc(plans[p].name)}</option>`).join('')}</select></td>
      <td><input class="input" type="date" data-paid value="${day(c.paidUntil)}"></td>
      <td>${c.live} live / ${c.sites}</td>
      <td class="muted">${nice(c.createdAt)}</td>
      <td><button class="btn btn-dark btn-sm" data-save>Save</button>
          <button class="btn btn-line btn-sm" data-trial>+7 trial days</button>
          <button class="btn btn-ghost btn-sm" data-reset>Reset password</button>
          ${c.isAdmin ? '' : c.suspendedAt ? '<button class="btn btn-dark btn-sm" data-unsuspend>Reinstate</button>' : '<button class="btn btn-line btn-sm" style="color:#c0392b" data-suspend>Suspend…</button>'}</td>
    </tr>`).join('') || '<tr><td colspan="7" class="muted">No clients yet.</td></tr>'}</tbody>`;

  $('#sites').innerHTML = `<thead><tr><th>Website</th><th>Owner</th><th>Status</th><th>Custom domain</th><th>Updated</th><th></th></tr></thead><tbody>
    ${sites.map((s) => `<tr data-site="${s.id}">
      <td><b>${esc(s.name)}</b><br><a class="small" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url.replace(/^https?:\/\//, ''))}</a></td>
      <td class="muted">${esc(s.email)}</td>
      <td>${s.admin_locked ? '<span class="pill offline">Paused by you</span>' : `<span class="pill ${s.status === 'published' ? 'live' : s.status === 'offline' ? 'offline' : 'draft'}">${esc(s.status)}</span>`}</td>
      <td><input class="input" data-domain placeholder="theirbusiness.com" value="${esc(s.custom_domain || '')}"></td>
      <td class="muted">${nice(s.updated_at)}</td>
      <td><button class="btn btn-dark btn-sm" data-sitesave>Save</button>
          <button class="btn btn-line btn-sm" data-lock="${s.admin_locked ? 0 : 1}">${s.admin_locked ? 'Un-pause' : 'Pause site'}</button></td>
    </tr>`).join('') || '<tr><td colspan="6" class="muted">No websites yet.</td></tr>'}</tbody>`;

  $$('#clients tr[data-id]').forEach((tr) => {
    const id = tr.dataset.id;
    $('[data-save]', tr).onclick = () => act(() => api(`/users/${id}`, { plan: $('[data-plan]', tr).value, paidUntil: $('[data-paid]', tr).value || null }), 'Client updated.');
    $('[data-trial]', tr).onclick = () => act(() => api(`/users/${id}`, { extendTrialDays: 7 }), 'Trial extended by 7 days.');
    $('[data-reset]', tr).onclick = async () => {
      if (!confirm('Reset this client’s password? They will be logged out.')) return;
      try {
        const { tempPassword } = await api(`/users/${id}/reset-password`, {});
        prompt('Send the client this temporary password:', tempPassword);
      } catch (e) {
        toast(esc(e.message), true);
      }
    };
  });
  $$('#clients tr[data-id]').forEach((tr) => {
    const id = tr.dataset.id;
    const sb = $('[data-suspend]', tr);
    if (sb) sb.onclick = () => askSuspend(id, $('b', tr).textContent);
    const ub = $('[data-unsuspend]', tr);
    if (ub) ub.onclick = () => confirm('Reinstate this account? They can log in again and their live websites go back online.') && act(() => api('/users/' + id + '/unsuspend', {}), 'Account reinstated.');
  });
  const tick = (ok, text) => '<li style="color:' + (ok ? '#15803d' : '#c0392b') + '">' + (ok ? '✓ ' : '✗ ') + text + '</li>';
  $('#payments').innerHTML = '<p>' + (payments.live ? '<b style="color:#15803d">Card payments are connected</b> through ' + esc(payments.provider) + '.' : '<b style="color:#c0392b">Card payments are not connected.</b> Clients see “Request plan”, nothing is charged, and you switch plans on by hand (Paid until).') + '</p>' +
    '<ul style="list-style:none;padding:0;margin-top:8px;display:grid;gap:4px;font-size:.9rem">' +
    tick(payments.checkoutLinks.starter, 'Checkout link set (LEMON_CHECKOUT_STARTER)') + tick(payments.webhookSecret, 'Webhook secret set (LEMON_WEBHOOK_SECRET)') + tick(payments.variantMapping, 'Variant id mapped to the plan (LEMON_VARIANT_STARTER)') + '</ul>' +
    '<p class="muted small" style="margin-top:8px">Webhook address to add in ' + esc(payments.provider) + ': <code>' + esc(payments.webhookUrl) + '</code>. Card details are handled entirely by the provider’s checkout; this app never sees or stores them.</p>';
  $('#failures').innerHTML = aiFailures.length
    ? aiFailures.map((f) => '<div style="padding:14px 0;border-bottom:1px solid #eee"><b>' + (f.kind === 'edit' ? 'Edit' : 'Generate') + '</b> <span class="muted">· ' + esc(f.site_name || 'unknown site') + (f.email ? ' · ' + esc(f.email) : '') + ' · ' + new Date(f.created_at).toLocaleString() + '</span><div style="color:#c0392b;font-family:ui-monospace,monospace;font-size:13px;margin-top:4px">' + esc(f.error) + '</div></div>').join('')
    : '<p class="muted" style="padding:14px 0">No AI failures logged. Problems with AI builds and edits will appear here.</p>';
  $$('#sites tr[data-site]').forEach((tr) => {
    const id = tr.dataset.site;
    $('[data-sitesave]', tr).onclick = () => act(() => api(`/sites/${id}`, { customDomain: $('[data-domain]', tr).value }), 'Website updated.');
    const lock = $('[data-lock]', tr);
    lock.onclick = () => act(() => api(`/sites/${id}`, { locked: lock.dataset.lock === '1' }), lock.dataset.lock === '1' ? 'Site paused.' : 'Site un-paused.');
  });
}

// Client records: where the data is stored, the owners' assistant answers, and every order.
const STATUS = { new: 'New', awaiting_payment: 'Waiting for payment', paid: 'Paid', ready: 'Ready', completed: 'Completed', cancelled: 'Cancelled' };
async function loadRecords() {
  const r = await api('/records');
  const st = r.storage;
  const store = '<p style="padding:10px 14px;border-radius:12px;background:' + (st.persistent ? '#ecfdf3;color:#166534' : '#fdecec;color:#991b1b') + '"><b>' +
    (st.persistent ? '✓ Data is stored permanently.' : '✗ Data is NOT stored permanently: it can be lost when the server restarts.') + '</b><br>' +
    'Database: ' + esc(st.database) + ' · Photos and files: ' + esc(st.files) +
    (st.persistent ? '' : '<br>Set DATABASE_URL and STORAGE_DRIVER=s3 (Supabase) on the host and redeploy.') + '</p>';
  const intakes = r.intakes.map((i) => {
    const done = i.items.filter((x) => x.answer).length;
    return '<details style="border-top:1px solid #eee;padding:12px 0"><summary style="cursor:pointer"><b>' + esc(i.siteName) + '</b> <span class="muted">· ' + esc(i.email) + ' · ' + done + ' of ' + i.items.length + ' answered' + (i.answeredAt ? ' · last ' + nice(i.answeredAt) : '') + '</span></summary>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0"><input class="input" readonly value="' + esc(i.url) + '" style="flex:1;min-width:240px">' +
      '<button class="btn btn-line btn-sm" data-copy="' + esc(i.url) + '">Copy link</button>' +
      '<a class="btn btn-line btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent('Hi! Here is your website assistant. It asks a few quick questions and your answers go straight into your website: ' + i.url) + '">Send on WhatsApp</a></div>' +
      '<ol style="padding-left:1.2rem;display:grid;gap:6px;font-size:.92rem">' + i.items.map((x) => '<li><b>' + esc(x.ask) + '</b><br>' + (x.answer ? esc(x.answer) : '<i class="muted">Not answered yet</i>') + '</li>').join('') + '</ol></details>';
  }).join('') || '<p class="muted">No assistant links yet. Create one from a site’s Settings → Questions for the owner.</p>';
  const orders = r.orders.length
    ? '<div class="table-wrap"><table><thead><tr><th>Order</th><th>Website</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Date</th></tr></thead><tbody>' +
      r.orders.map((o) => '<tr><td><b>' + esc(o.ref) + '</b></td><td>' + esc(o.siteName) + '</td><td>' + esc(o.name) + '<br><span class="muted small">' + esc(o.phone) + '</span></td><td class="small">' +
        o.items.map((l) => l.qty + ' × ' + esc(l.name)).join('<br>') + '</td><td>' + (o.items.some((l) => !l.price) ? 'To confirm' : esc(o.currency) + o.total.toLocaleString('en-US')) + '</td><td>' + esc(STATUS[o.status] || o.status) + '</td><td class="muted">' + nice(o.createdAt) + '</td></tr>').join('') + '</tbody></table></div>'
    : '<p class="muted">No orders yet.</p>';
  $('#records').innerHTML = store +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px"><h3 style="margin:0">Owner answers</h3><a class="btn btn-dark btn-sm" href="/api/admin/records.csv">Download all records (CSV)</a></div>' + intakes +
    '<h3 style="margin:18px 0 8px">Orders (newest 500)</h3>' + orders;
  $$('#records [data-copy]').forEach((b) => (b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); toast('Link copied.'); } catch { prompt('Copy this link:', b.dataset.copy); }
  }));
}

const fmt = (mb) => (mb >= 1 ? mb.toFixed(2) + ' MB' : Math.round(mb * 1024) + ' KB');
async function loadUsage() {
  const u = await api('/usage');
  $('#usage-stats').innerHTML = [
    [fmt(u.server.rssMb), 'Server memory (RSS)'],
    [fmt(u.server.cacheMb), 'Page cache in memory (' + u.server.cacheEntries + ' files)'],
    [fmt(u.totals.bucketMb), 'All tenants in the bucket'],
    [fmt(u.totals.databaseMb), 'Drafts and versions in the database'],
  ].map(([v, l]) => '<div class="card stat"><b>' + v + '</b><span>' + l + '</span></div>').join('');
  const max = Math.max(1, ...u.sites.map((s) => s.totalBytes));
  const rows = u.sites.map((s) => '<tr><td><b>' + esc(s.name) + '</b><br><span class="muted small">' + esc(s.email) + '</span></td>' +
    '<td>' + fmt(s.bucketBytes / 1048576) + '</td><td>' + s.bucketFiles + '</td>' +
    '<td>' + fmt(s.databaseBytes / 1048576) + ' <span class="muted small">(' + s.versions + ' versions)</span></td>' +
    '<td>' + fmt(s.memoryBytes / 1048576) + '</td><td><b>' + fmt(s.totalBytes / 1048576) + '</b></td>' +
    '<td style="min-width:120px"><div class="meter"><i style="width:' + Math.max(2, (s.totalBytes / max) * 100) + '%"></i></div></td></tr>').join('');
  $('#usage').innerHTML = '<thead><tr><th>Website</th><th>Bucket</th><th>Files</th><th>Database</th><th>In memory now</th><th>Total</th><th></th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="7" class="muted">No websites yet.</td></tr>') + '</tbody>';
}

function askSuspend(id, who) {
  const d = $('#sus');
  $('#sustitle').textContent = 'Suspend ' + who;
  $('#susreason').value = '';
  d.showModal();
  $('#suscancel').onclick = () => d.close();
  $('#susgo').onclick = async () => {
    const reason = $('#susreason').value.trim();
    if (reason.length < 5) return toast('Please give a reason the user will understand.', true);
    d.close();
    await act(() => api('/users/' + id + '/suspend', { reason }), 'Account suspended. Their websites are offline.');
  };
}

async function act(fn, msg) {
  try {
    await fn();
    toast(msg);
    await load();
  } catch (e) {
    toast(esc(e.message), true);
  }
}

$('#reload').onclick = () => Promise.all([load(), loadUsage(), loadRecords()]).catch((e) => toast(esc(e.message), true));
load().catch((e) => toast(esc(e.message), true));
loadUsage().catch((e) => toast(esc(e.message), true));
loadRecords().catch((e) => toast(esc(e.message), true));
