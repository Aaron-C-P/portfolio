// Real checks on a finished page, run by the SEO, Quality and Responsive agents. Each check inspects the actual HTML.
// They are static checks (no browser), so they catch structural problems, not everything a phone could show;
// the device preview and QR code are there for the rest.
const count = (html, re) => (html.match(re) || []).length;

export function checkPage(html, brief = {}) {
  const out = { seo: { passed: [], failed: [] }, qa: { passed: [], failed: [] }, responsive: { passed: [], failed: [] } };
  const test = (group, ok, pass, fail) => (ok ? out[group].passed.push(pass) : out[group].failed.push(fail));
  const title = (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
  const desc = (html.match(/<meta name="description" content="([^"]*)"/i) || [])[1] || '';
  const h1s = count(html, /<h1[\s>]/gi);

  test('seo', title.length >= 10 && title.length <= 70, `title is ${title.length} characters`, `title is ${title.length} characters (aim for 10 to 70)`);
  test('seo', desc.length >= 50 && desc.length <= 160, 'meta description set', `meta description is ${desc.length} characters (aim for 50 to 160)`);
  test('seo', h1s === 1, 'one main heading', `${h1s} main headings (should be exactly 1)`);
  test('seo', /application\/ld\+json/.test(html), 'business structured data included', 'no structured data');
  test('seo', /property="og:title"/.test(html), 'social sharing tags set', 'no social sharing tags');

  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  const noAlt = imgs.filter((i) => !/\balt=/.test(i)).length;
  test('qa', noAlt === 0, imgs.length === 1 ? 'the image has alt text' : `all ${imgs.length} images have alt text`, `${noAlt} image${noAlt > 1 ? 's' : ''} without alt text`);
  const links = (html.match(/href="([^"]*)"/g) || []).map((h) => h.slice(6, -1));
  const bad = links.filter((l) => l === '' || /^(tel|mailto|https:\/\/wa\.me)\/?$/.test(l) || /undefined|null/.test(l));
  test('qa', !bad.length, `${links.length} link${links.length === 1 ? '' : 's'} look${links.length === 1 ? 's' : ''} valid`, `${bad.length} broken-looking link${bad.length > 1 ? 's' : ''}`);
  const anchors = [...html.matchAll(/href="#([\w-]+)"/g)].map((m) => m[1]).filter((id) => id !== 'home' || true);
  const missingIds = [...new Set(anchors)].filter((id) => !new RegExp(`id="${id}"`).test(html));
  test('qa', !missingIds.length, 'every menu link has a section to land on', `menu links with no section: ${missingIds.join(', ')}`);
  test('qa', !/<script\b(?![^>]*ld\+json)/i.test(html), 'no scripts that could slow or break the page', 'page contains scripts');
  const fake = brief.phone && !html.includes(String(brief.phone).trim());
  test('qa', !fake, 'contact details match what you gave us', 'the phone number you gave us is missing from the page');
  test('qa', Buffer.byteLength(html) < 60_000, `page is ${Math.round(Buffer.byteLength(html) / 1024)} KB`, 'page is larger than 60 KB');

  test('responsive', /name="viewport"/.test(html), 'viewport set for phones', 'no viewport tag');
  test('responsive', /@media \(max-width:860px\)/.test(html) && /@media \(max-width:600px\)/.test(html), 'tablet and phone breakpoints present', 'missing tablet or phone breakpoint');
  test('responsive', /overflow-x:clip/.test(html), 'sideways scrolling is blocked', 'no guard against sideways scrolling');
  test('responsive', !/\b(?:width|min-width):\s*\d{4,}px/.test(html.replace(/<svg[\s\S]*?<\/svg>/g, '')), 'no fixed widths wider than a phone', 'a fixed width wider than a phone was found');
  const tables = count(html, /<table\b/gi);
  test('responsive', count(html, /class="tablewrap/g) >= tables, tables ? `${tables} table${tables > 1 ? 's' : ''} scroll or stack on phones` : 'no tables to break', 'a table is not wrapped for phones');
  test('responsive', /class="burger"/.test(html) && /prefers-reduced-motion/.test(html), 'phone menu and reduced-motion support present', 'phone menu or reduced-motion support missing');
  return out;
}
