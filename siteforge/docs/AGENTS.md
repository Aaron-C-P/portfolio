# The build team

Building a site is not one giant AI request. A team of agents works through real steps; every message the owner sees
on the building screen comes from a step that actually ran (nothing is animated for show).

| Agent | Job | Real work behind it |
| --- | --- | --- |
| Research | Reads the brief and lists what is missing | `missingInfo()` in `src/brief.js` |
| Design | Picks the layout for the industry (hero style, section order, colours) | `designSpec()` in `src/library.js` |
| Lead Developer | Plans the words, hands out small jobs, reviews every result, changes the plan when something fails | `src/agents.js` |
| Content Writer | Writes the words, **at most two sections per pass**, inside a word budget | `writeCopy()` in `src/ai.js` (the only AI call) |
| Marketing | Headline, calls to action, trust points | from the design spec and the brief |
| Page Builder | Assembles the page from the component library | `renderSite()` in `src/library.js` |
| SEO, Quality, Responsive | Check the finished page | `checkPage()` in `src/qa.js` |

When the writer fails (breaks the format, times out, goes overboard past 150% of its word budget, or invents a phone
number) it tells the lead. The lead changes the path: first one section at a time and 40% shorter, then shorter again,
then the built-in wording. A build always finishes. With no AI key the same team runs offline. Failures are logged in
`ai_failures` and shown on /admin.

Writer results are cached (same brief and section → same words, no new AI call).

Code: `src/agents.js`. Messages are stored in `agent_events` and returned by `GET /api/jobs/:id?after=<seq>`.

## What each website costs to host

`GET /api/sites/:id/usage` (owner) and `GET /api/admin/usage` (admin) report, per website: bytes in the bucket
(`sites/<id>/`), files, drafts and saved versions in the database, and what is cached in server memory. The admin page
shows them as a table with server memory and total cache.

## Tests

`npm test` includes `test/team.test.js` (misbehaving writers, 200 builds at once), `test/journey.test.js`
(sign up, build, publish, visit, edit, unpublish, 25 owners at once, per-tenant numbers), `test/documents.test.js`
(business form, DOCX/PDF/TXT reading, layouts per industry, checks, QR, signed links) and `test/safety.test.js`
(suspending and reinstating accounts, AI failure log).
