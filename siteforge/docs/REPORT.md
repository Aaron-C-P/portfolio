# Webber Sites: upgrade report

## 1. Already present (kept working)
- Sign up / log in, trials and plans, the owner dashboard, the admin panel.
- Build jobs with a Lead / Writer / Builder team, cached drafts, versions, publish and unpublish.
- Subdomain, `/s/<slug>/` and custom-domain serving.
- Postgres or Supabase (or PGlite locally), S3 or local storage.
- Lemon Squeezy checkout and webhook.
- Asset uploads, the AI edit box, per-site usage numbers.

## 2. Improved
- **Generation:** the AI no longer writes whole pages.
  - It writes only the words, at most two sections per pass, and the page is assembled from a component library.
  - Builds are cheaper, faster and always valid HTML.
- **Agents:** the team grew from 3 to 9.
  - The new roles are research, design, marketing, SEO, quality and responsive.
  - Every bubble comes from a real step: missing-info analysis, design spec, writer passes, render, page checks.
- **Landing page:** rebuilt in the portfolio style.
  - Animated hero with live example sites in browser frames, a 5-step journey, an examples gallery, the team, an honesty note, pricing and FAQ.
- **Builder:** Desktop, Tablet and Phone preview, plus a Checks tab.
- **Billing:** with card payments off, clients see "Request plan" and an honest notice. The fake "Most popular" badge is gone.
- **Admin:** stats for suspended accounts and AI failures, plus a payments readiness checklist.
- **Dialogs:** modal dialogs are centred with a dimmed backdrop. A CSS reset had pinned them top-left.
- **Caching:** CSS and JS links are now stamped with a version, so a deploy shows up at once instead of after an hour of browser cache.

## 3. New
- **Component library** (`src/library.js`):
  - Seven industry profiles (food, beauty, trades, professional, retail, tech, learning) with different hero styles and section orders.
  - Components: nav, hero (slideshow, split, centred, dark), trust bar, services, products, pricing table, gallery, about, testimonials, FAQ, call to action, contact form, footer, plus JSON-LD.
  - A section appears only if the owner gave its content, so no reviews, prices or FAQs are invented.
- **Motion, CSS only** (previews never run scripts):
  - Ken Burns slideshow, entrance animations, scroll reveals, parallax, scroll progress bar.
  - Everything switches off under `prefers-reduced-motion`.
- **Phone layout:**
  - The checkbox menu works without JavaScript.
  - Pricing tables become cards on small screens.
  - Verified on all 6 example sites at 375 px with no sideways scrolling.
- **Business form** (`src/documents.js`):
  - Downloadable DOCX or TXT template.
  - Upload DOCX, PDF or TXT; answers are mapped onto the brief.
  - Anything missing becomes a follow-up question.
  - If the file isn't our form, the AI extracts the details instead.
  - Logo and photo uploads are supported.
- **Page checks** (`src/qa.js`):
  - SEO: title, description, one h1, structured data, social tags.
  - Quality: alt text, links, anchors, no scripts, contact details, page size.
  - Responsive: viewport, breakpoints, overflow, tables, menu, reduced motion.
- **Phone testing:** a QR code (built-in encoder, checked with an independent decoder) for a signed 24-hour preview link, `/p/<site>/<token>/`. On localhost the app warns that a phone can't reach the link.
- **Examples:** six clearly fictional example businesses at `/examples/<key>`.
- **Moderation:**
  - **Suspend…** with a reason, which the user sees when they try to log in.
  - All of their sites go offline (503), sessions end, builds stop, and share links die. Nothing is deleted.
  - **Reinstate** reverses it, and both actions are logged.
- **AI failure log:** builds, edits, document reading and writer steps are logged and shown on /admin.

## 3b. Added after reviewing sites.entysin.com
- **Design tab** (`src/design.js`, builder): instant, no AI, and the owner's own text and photo edits are kept.
  - Six style directions (Modern, Studio, Elegant, Artisan, Bold, Playful)
  - Brand colour, from swatches or any colour; placeholder photos follow it
  - Background: Light, Warm, Cool or Dark
  - Move sections up or down, or hide and show them. Hidden sections are kept, and the menu follows.
  - Each change is saved in History.
- **Download website (ZIP):** `index.html`, the photos, placeholder images as files and a README on how to host it anywhere.
- **Translate** into 13 languages with the AI.
  - Only the words change: text, alt text, title and description. Names, prices and phone numbers stay as they are.
  - It uses one AI change.
- **Tests:** `test/design.test.js` (5) covers all three features.

## 3c. Online ordering (built for the first client, a dessert studio)
- **Order form on the site** (`src/shop.js`): menu with prices or "price on request", quantities, pickup or delivery,
  wanted date and notes. It is a plain HTML form with no scripts, so it works on a subdomain, `/s/<slug>/`, a custom
  domain and in a downloaded ZIP (that copy posts to `/o/<site id>`).
- **Prices come from the server**, never from the form. A resent order (a refresh) is stored once, and a hidden field
  stops bots. Orders are limited to 10 per 15 minutes per visitor, and they are refused while the site is unpublished,
  the owner is suspended, or the plan has lapsed.
- **Thank-you page:** order number, items, total, and how to pay by bank transfer. The bank details are typed in by the
  owner and only shown after an order. It also has a WhatsApp button to send proof of payment, or to confirm the total
  when items have no set price.
- **Orders tab** in the dashboard:
  - counts, unpaid and paid totals
  - a "Still to make" list
  - order cards with status (New, Waiting for payment, Paid, Ready, Completed, Cancelled), WhatsApp and Call
  - CSV download
  - order form settings: items, prices, sold out, deadline, fulfilment and payment details
- `scripts/setup-client-site.mjs` builds a client's site from a JSON file and a photo folder through the public API, so
  the same setup can be run on the local demo or the live server.
- **Tests:** `test/orders.test.js` (4). Covers the form, pricing, spam, dedupe, the full HTTP flow, other owners being
  blocked, and closing orders.

## 4. Still incomplete
- Pages: each site is still a single page. Entysin builds several.
- Translation was tested with a stand-in for the AI (`test/design.test.js`), not against a live model, because no AI key is set locally.
- **Reference B** (sites.entysin.com) was refused by the browser, so the user journey follows the existing Webber flow.
- **AI edits** still send the whole page. Section-level edits using the `<!--s:id-->` markers are prepared but not wired up.
- **Scanned PDFs** (photos of paper) are not read. Only PDFs with selectable text are.
- **Contact form** opens the visitor's email app (mailto). There is no server-side form inbox yet.
- **Card payments** need the Lemon Squeezy settings below. Until then plans are switched on by hand.

## 5. How costs went down
- **Words only:** the AI writes the words, not the HTML. Output tokens per build drop sharply, and the builder reports an estimate of tokens saved per build.
- **Cache:** identical writer requests come from a cache (up to 200 entries).
- **No repeat requests for answers already given:** the business form is read without AI. The AI is only used for documents that aren't our form.
- **No AI at all for layout, checks or examples.** These are plain code.

## 6. Tested
- **Full suite** (`node test/run.mjs`): all files pass.
  - `documents.test.js` (9): template, DOCX, TXT, PDF, layouts per industry, no invented sections, animation without scripts, all checks green, XSS escaping, QR, signed links.
  - `safety.test.js` (2): the full suspend and reinstate flow with tenant isolation; AI failure logging.
  - Earlier suites: the team stress test (200 builds at once) and the journey tests.
- **In the browser:**
  - landing page
  - document upload filling the form, with only real gaps asked
  - a build with photos, with the real agent log
  - tablet and phone preview, Checks tab all green
  - QR modal and share link (200)
  - admin Suspend dialog: site 503, login 403 with the reason, live count 8 → 7
  - Reinstate: back to 200
  - Payments and AI failure cards
  - all 6 examples at phone width, including the menu

## 7. External setup still needed
- **Lemon Squeezy:** `LEMON_CHECKOUT_STARTER`, `LEMON_WEBHOOK_SECRET` and `LEMON_VARIANT_STARTER`, plus the webhook URL shown on /admin.
- **`APP_URL`:** must be a public address for phone QR previews to work on a real phone.
- **`APP_SECRET`:** keeps preview links valid across restarts.
- **AI:** `OPENROUTER_API_KEY` (or Anthropic) for AI-written words. Without one, the built-in wording is used.
- **Supabase:** `DATABASE_URL` and S3 storage settings for permanent data, already documented in DEPLOY.md.
