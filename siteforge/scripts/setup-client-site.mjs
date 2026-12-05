// Builds a client's site in a running Webber from a JSON file and a folder of photos, through the same API the dashboard uses.
// Works against the local demo server or the live one, so a client site can be set up once and handed over.
//
//   node scripts/setup-client-site.mjs <client.json> <photos-folder>
//
// Environment:
//   WEBBER_URL       default http://localhost:3077
//   WEBBER_EMAIL     the account that will own the site (created if it does not exist yet)
//   WEBBER_PASSWORD  its password (at least 10 characters)
//
// client.json holds { slug?, brief, logo?, photos: [file names], ordering?, intake?: { intro, questions } }.
// The intake questions become the owner's assistant link (see src/intake.js), printed at the end. Bank details are left out on purpose:
// the owner types them into the Orders tab themselves.
import fs from 'node:fs';
import path from 'node:path';

const [jsonFile, photoDir] = process.argv.slice(2);
if (!jsonFile || !photoDir) {
  console.error('Usage: node scripts/setup-client-site.mjs <client.json> <photos-folder>');
  process.exit(1);
}
const BASE = (process.env.WEBBER_URL || 'http://localhost:3077').replace(/\/$/, '');
const EMAIL = process.env.WEBBER_EMAIL;
const PASSWORD = process.env.WEBBER_PASSWORD;
if (!EMAIL || !PASSWORD) {
  console.error('Set WEBBER_EMAIL and WEBBER_PASSWORD for the account that will own the site.');
  process.exit(1);
}
const spec = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));

let cookie = '';
async function call(method, url, body, headers = {}) {
  const raw = Buffer.isBuffer(body);
  const res = await fetch(BASE + url, {
    method,
    headers: { ...(raw ? {} : { 'content-type': 'application/json' }), cookie, ...headers },
    body: body == null ? undefined : raw ? body : JSON.stringify(body),
  });
  const set = res.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}
const must = (r, what) => {
  if (r.status >= 300) throw new Error(`${what} failed (${r.status}): ${r.json.error || 'no message'}`);
  return r.json;
};

// Sign in, or make the account the first time.
let auth = await call('POST', '/api/auth/login', { email: EMAIL, password: PASSWORD });
if (auth.status !== 200) auth = await call('POST', '/api/auth/signup', { email: EMAIL, password: PASSWORD, name: spec.brief.name });
must(auth, 'Signing in');
console.log('Signed in as', EMAIL);

const { site } = must(await call('POST', '/api/sites', { brief: spec.brief, slug: spec.slug, deferBuild: true }), 'Creating the site');
console.log('Site created:', site.slug, `(${site.id})`);

const upload = async (file) => {
  const body = fs.readFileSync(path.join(photoDir, file));
  return must(await call('POST', `/api/sites/${site.id}/assets`, body, { 'x-filename': encodeURIComponent(file), 'content-type': 'application/octet-stream' }), `Uploading ${file}`).path;
};
const logo = spec.logo ? await upload(spec.logo) : '';
const images = [];
for (const f of spec.photos || []) images.push(await upload(f));
console.log(`Uploaded ${images.length} photo${images.length === 1 ? '' : 's'}${logo ? ' and the logo' : ''}`);

// Build the page with the photos and the order form in place.
const { jobId } = must(await call('POST', `/api/sites/${site.id}/regenerate`, { brief: { ...spec.brief, logo, images, ordering: spec.ordering } }), 'Building the page');
for (let n = 0; n < 240; n++) {
  const { job } = must(await call('GET', `/api/jobs/${jobId}`), 'Checking the build');
  if (job.status === 'done' || job.status === 'error' || job.status === 'failed') {
    if (job.status !== 'done') throw new Error(`Build failed: ${job.error || job.message}`);
    console.log('Page built:', job.message || 'ready');
    break;
  }
  await new Promise((r) => setTimeout(r, 1500));
}
if (spec.ordering) {
  const shop = must(await call('PUT', `/api/sites/${site.id}/shop`, { ordering: spec.ordering }), 'Opening ordering');
  console.log(`Ordering ${shop.ordering.enabled ? 'open' : 'closed'} with ${shop.ordering.items.length} items`);
}
// The owner's assistant link: questions written from what the client already said, answers fill in the site.
let intakeUrl = '';
if (spec.intake) {
  const { intake } = must(await call('POST', `/api/sites/${site.id}/intake`, spec.intake), 'Creating the assistant link');
  intakeUrl = intake.url;
  console.log(`Assistant link with ${intake.items.length} questions`);
}
if (intakeUrl) console.log(`\nSend the owner: ${intakeUrl}`);
console.log(`\nDashboard: ${BASE}/app  (open “${site.name}”)\nPreview:   ${BASE}/preview/${site.id}/\nNot published yet: check it, add bank details in the Orders tab, then press Publish.`);
