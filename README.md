# Tidyhome · cleaning intake portfolio demo

A fictional residential cleaning company with a customer website and a separate owner workspace. All seeded customers use example.com addresses. No follow-up is ever sent automatically, including after approval.

## Run locally

Node.js 22.13+ is required for the website. `npm run demo` explicitly forces simulated mode, even if your shell or `.env.local` says otherwise. No n8n install or API keys are needed.

```sh
npm install
cp .env.example .env.local
npm run demo
```

Customer site: http://127.0.0.1:3000/

Owner login: http://127.0.0.1:3000/owner/login (also reached by opening `/owner`). No owner link is present on the customer site.

Portfolio demo credentials to share:

- Email: `owner@tidyhome.demo`
- Password: `TidyHome2026!`

The portfolio intentionally stays in `DEMO_MODE=true`, per the final scope decision. It uses suggested FAQ buttons, custom chat with prewritten replies, simulated follow-up drafts, and local sheet writes. It never calls OpenAI or Google Sheets, even if credentials are present. Public FAQ/lead requests share a bounded process-wide budget of 120 requests/minute and an 8 KiB JSON limit. It runs without n8n or external credentials. Fictional leads and drafts are seeded once into the local SQLite database. Public submissions add sample inquiries to that same demo workspace. Use sample details only.

## Live demo on Cloudflare

The hosted demo runs at https://tidyhome.christinamarie.dev as static pages plus a Cloudflare Worker (`worker/index.mjs`) that serves the same API as the Next.js routes (`src/api.mjs`). Each visitor gets a private workspace in its own Durable Object, linked to a cookie and deleted after a day, so nobody sees what another visitor typed. Requests are limited to 60 a minute per IP address, and the hosted demo is always simulated.

`npm run preview` builds and runs that version locally, and `node scripts/cloudflare-smoke.mjs` checks it. To host your own copy, change the domain in `wrangler.jsonc` and `src/seo.mjs`, then connect the repository in Cloudflare with build command `npm run build` and deploy command `npx wrangler deploy`.

## Owner access and approval

The server validates a signed, expiring, HttpOnly, SameSite=Strict cookie before rendering `/owner`, returning owner data, or accepting review/export actions. Cookies use Secure on HTTPS. Login has a bounded per-process throttle; logout clears the cookie. Set a random `SESSION_SECRET` for stable sessions across server restarts. The public demo login is intentionally shareable and must only expose dummy data. For private use, set `OWNER_EMAIL`, `OWNER_PASSWORD`, and `SESSION_SECRET` and use HTTPS. This local portfolio app is not a multi-tenant production deployment.

New drafts enter `pending_approval`. The owner can approve or reject; both decisions are recorded, and neither sends a message. Customer APIs return a confirmation without exposing lead IDs, draft text, audit history, or owner data.

## Audit and retries

SQLite commits state and audit events atomically. The dashboard shows FAQ answers, lead creation, normalized-email duplicate checks, integration attempts/results, and each draft decision. Integration writes retry three times with exponential backoff. Exhausted attempts keep local data; **Retry sheet export** replays saved records and clears recovered lead states. `SIMULATE_SHEETS_FAILURES=1` exercises retry recovery. Demo sheet records persist in `data/demo-sheets.sqlite`.

## Live workflow configuration

Set `DEMO_MODE=false`, supply `OPENAI_API_KEY`, `WORKFLOW_TOKEN`, `N8N_WEBHOOK_URL`, and the owner/session settings. The runtime uses `gpt-4.1-mini` with strict Responses API function calls, validates returned tool arguments, and exposes no sending tool.

`workflows/intake.json` orchestrates FAQ answer → lead capture/dedupe → draft follow-up → persist approval queue → export to Google Sheets. FAQ requests skip lead steps. Authenticated callbacks use `/api/workflow`. The durable human approval queue lives in SQLite rather than an open n8n execution.

```sh
npm run n8n:install
npm run n8n:setup
npm run n8n:start
```

The isolated n8n runtime uses `runtime/package.json`, compatible Python selection on macOS, and pinned AWS dependencies. Installation, credential import, workflow publication, and real webhook execution have been verified locally with n8n 2.45.7 on Node.js 24.7.0. The isolated runtime lockfile is tracked for reproducible installation. n8n requires Node.js 24+; the standalone Next.js demo supports Node.js 22.13+. For an existing n8n instance, import the workflow and assign Header Auth `X-Workflow-Token` matching `WORKFLOW_TOKEN`. Set `INTAKE_BASE_URL` to the Next.js server and `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`, then publish the workflow.

## Google Sheets (the sole business integration)

Create a spreadsheet and Apps Script project. Paste `integrations/google-sheets.gs`; set Script Properties `SPREADSHEET_ID` and `INTAKE_TOKEN`. Deploy as a web app executing as owner with access allowing server requests. Set `GOOGLE_SHEETS_WEBHOOK_URL` to its HTTPS `/exec` URL and `GOOGLE_SHEETS_TOKEN` to the shared secret.

The receiver authenticates, locks the check-and-append operation, and deduplicates immutable record IDs. The **Intake records** tab stores lead records, draft states, and audit events as JSON. Customer content cannot become spreadsheet formulas. Export-result telemetry appears in the next export; local results are visible immediately. Live Google/OpenAI verification is outside the final portfolio-demo scope. The optional self-hosted live path is provided in source and remains unverified against live providers.

## Verification and design

`npm test` checks persistence, concurrent dedupe, retries, tool-call validation, API authorization, login, session tampering, and approval behavior. `npm run build` builds production assets. With the app running, `npm run test:smoke` exercises the public and authenticated HTTP flows, adds a sample lead, and verifies the persisted exported audit and draft-state records in the demo-sheet simulator. With n8n also running, `npm run test:workflow` calls the actual authenticated webhook and verifies FAQ answering, lead capture, normalized-email deduplication, a single pending-approval draft, and successful sheet export. These checks use fictional data in demo mode; OpenAI and Sheets are simulated while n8n itself is real.

Design direction references the supplied [Gleamer Figma template](https://www.figma.com/design/S492jYB4k0A0Rn26rfFKiL/). Its canvas did not render during inspection, so this is an original blue-and-cream cleaning-service interpretation, not a pixel reproduction. The living-room photograph is served from Unsplash.

For recovery verification, restart the Next.js server with `SIMULATE_SHEETS_FAILURES=1`, leave n8n running, then run `EXPECT_SIMULATED_FAILURE=true npm run test:workflow`. The check requires a *new* failure and a successful retry in the authenticated audit log, verifies duplicate submissions produce one lead and draft, and reads the durable demo-sheet mirror to confirm business audit records were exported exactly once. This recovery check has passed through the actual n8n runtime.

See `ACCEPTANCE.md` for requirement-by-requirement evidence and the remaining live-provider verification limits. The direct portfolio demo automatically exports each successful FAQ/lead action as well as owner review decisions.

## Demo walkthrough

![Tidyhome demo walkthrough](demo/tidyhome-demo.gif)

A short screenshot-based GIF of the customer assistant, sample inquiry, owner login, approval queue, and audit trail. All data is fictional; approval never sends a message.

## Search and AI discovery

Set `SITE_URL` to the public HTTPS origin (no path) for the production build. Leave it unset in previews: pages are then noindex, `robots.txt` blocks crawling, and the sitemap is empty.

The build provides page titles and descriptions, a canonical URL, a social card, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, and WebSite, WebApplication, and FAQPage JSON-LD. Tidyhome is fictional, so the structured data describes the demo and never claims a real local business. The owner workspace is always noindex.

Titles, descriptions, and the “About this demo” answers live in `src/seo.mjs`; the page, the JSON-LD, and `llms.txt` all read from it. `llms.txt` is optional, and Google Search ignores it. Indexing and rankings are not guaranteed.

## Owner triage and sales

Expand a request to assign one of the three fictional house cleaners, set its stage (new, contacted, quoted, won, or lost), enter a quote/sale value, and add an internal handoff note. Use the stage buttons, search, and cleaner filter to triage the inbox. Cleaner cards show active assignments and link back to their filtered requests. No notifications or appointments are created.

**Total sales** counts distinct requests currently marked won. **Won value** sums their USD values; it is not payments collected. A won request requires a positive value. Editing a won request updates that single sale; moving it to another stage removes it from the totals. Follow-up approval remains independent and never marks a sale. All edits are authenticated, persisted, and audited with before/after values. Sheet exports use immutable lead-revision records to preserve handoff and sales changes.

The audit log at the bottom starts collapsed. Expand it for history and sheet-export recovery. Preview images are located in `demo/`. The refreshed walkthrough GIF covers customer intake, owner login, sales metrics, cleaner handoff controls, six-request pagination, approval tabs, and the collapsed/expanded audit log.

## If n8n reports “Install n8n first”

This was the optional workflow launcher looking for `.local/n8n`, which is intentionally excluded from Git. It was not a Next.js build error. For the portfolio, run only `npm install` and `npm run demo`. The n8n setup/start scripts now exit cleanly with guidance in demo mode, even when n8n is absent. For an optional demo workflow test, first install it with `npm run n8n:install`, then run `npm run n8n:setup -- --demo-workflow` and `npm run n8n:start -- --demo-workflow`. Live-mode workflow setup still requires its documented credentials and runtime.
