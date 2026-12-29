<a id="readme-top"></a>

<!-- =========================================================================
  PROJECT HEADER
========================================================================== -->
<div align="center">
  <img src="images/favicon.svg" alt="NoteDayOf logo" width="84" height="84" />

  <h1>NoteDayOf</h1>

  <p>
    <strong>A minimalist, zero-cost notebook — a quiet place to remember the person, not just the date.</strong>
  </p>

  <p>
    <a href="https://notedayof-app.pages.dev/">Live App</a>
    &middot;
    <a href="https://notedayof.pages.dev/">Landing Page</a>
    &middot;
    <a href="https://github.com/SalmonTree1/NoteDayOf">Source</a>
    &middot;
    <a href="https://github.com/SalmonTree1/NoteDayOf/issues">Issues</a>
  </p>

  <p>
    <a href="./LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-2c2c2f?style=flat-square" alt="MIT License" />
    </a>
    <a href="https://notedayof-app.pages.dev/">
      <img src="https://img.shields.io/badge/cost-%240%20forever-a8322c?style=flat-square" alt="Free forever" />
    </a>
  </p>
</div>

<p align="center">
  <img src="designs/Home%20%C2%B7%20Up%20Next%20%E2%80%94%20Desktop.png" alt="NoteDayOf Up Next dashboard — desktop" width="900" />
</p>

<p align="center">
  <img src="designs/Home%20%C2%B7%20Up%20Next%20%E2%80%94%20Mobile.png" alt="NoteDayOf Up Next dashboard — mobile" width="375" />
</p>

<!-- =========================================================================
  TABLE OF CONTENTS
========================================================================== -->
<details>
  <summary>Table of Contents</summary>

- [Overview & Why](#overview--why)
- [Key Features](#key-features)
- [Supported Platforms & Targets](#supported-platforms--targets)
- [Quick Start](#quick-start)
- [Usage](#usage)
- [Configuration & Environment Variables](#configuration--environment-variables)
- [Architecture & Project Structure](#architecture--project-structure)
- [API Reference](#api-reference)
- [Database, Migrations & Seed Data](#database-migrations--seed-data)
- [Development, Testing & Quality](#development-testing--quality)
- [Deployment & Infrastructure](#deployment--infrastructure)
- [Security, Privacy & Data Handling](#security-privacy--data-handling)
- [Troubleshooting & FAQ](#troubleshooting--faq)
- [Roadmap & Known Limitations](#roadmap--known-limitations)
- [Contributing & Support](#contributing--support)
- [License & Acknowledgments](#license--acknowledgments)

</details>

---

## Overview & Why

Forgetting someone you care about creates quiet guilt. Sending a panicked "HBD!!" at midnight feels robotic. Existing tools make it worse: bloated calendars, dead spreadsheets, social feeds, and reminder apps that beg for daily attention with streaks and guilt-trip recaps.

NoteDayOf solves one pain well: **never miss a birthday, and actually mean what you say.** Friends populate your list through a single no-login magic link; every reminder carries real context (coffee orders, sizes, allergies, past gifts); and every alert ends in one tap straight into WhatsApp, Telegram, or SMS with a warm,  message.

The primary engineering trade-off is **boring, free-tier edge primitives over clever infrastructure**: raw D1 SQL with explicit `user_id` tenancy, Zod validation, Hono on Cloudflare Workers, Clerk JWT auth, Resend email, and a deterministic hourly cron with a `UNIQUE` log key for idempotent delivery. No ORM, no Redis, no background job framework, and no AI for now.

- **Target audience:** Thoughtful, busy people who want to show up like the friend they wish they were, without spending a Sunday typing 50 birthdays into a form.
- **Core stack / surfaces:** React 19 + Vite + Tailwind v4 + Geist (single-column dark/light SPA), Hono + Cloudflare Workers + D1 (REST API + cron), Clerk (auth), Resend (email), RFC 5545 `.ics` subscription.

## Key Features

- **Zero-labor capture:** Share a personal link in a group chat. Friends submit Name, Month/Day, optional Wishlist, and optional Birth Year with no account. Honeypot + 20/hour rate limit guard the form; submissions wait in a Pending Inbox with Approve / Merge / Dismiss and duplicate hints.
- **Up Next command center:** 30-day urgency feed (`01 / Today`, `02 / Coming up`, `03 / Later`), `In Nd` countdowns, milestone badges (`14d · gift`, `3d · prep`, `0d · wish`), yearly `Order Gift` / `Send Wish` check-offs, quick search by name or month, and user-defined tier filters.
- **User-defined tiers + tags:** Four defaults (`Inner Circle`, `Family`, `Friend`, `Work`) plus a `+ Tier` manager to add/delete your own; deletion is refused while contacts use the tier. Freeform tags support click-to-unlink and right-click delete-everywhere.
- **The mini-CRM:** Context Scratchpad (sizes, snacks, allergies, how you met), Gift Vault (Ideas + dated Past Gifts so you never repeat one), Custom Reminder Rules (Default 14d / Mute / 30d), Feb 29 leap-day indicator, and channel picker (`whatsapp | telegram | sms`).
- **One-tap follow-through:** Pre-written message `"Happy birthday, {firstName}! Hope your day is a good one."` with `Copy wish` and deep links to `wa.me`, `t.me`, or `sms:` — on the dashboard card, contact profile, and in every reminder email.
- **Deterministic reminders:** Hourly `0 * * * *` cron, one D1 read, Worker-side IANA `08:00` filter, alerts at 14 days / 3 days / birthday, Feb 28 or Mar 1 rule for leap-day births, `INSERT OR IGNORE` claim on `UNIQUE(contact_id, year, offset_days)` so overlapping ticks cannot double-send. Settings shows delivery status and a test-send button.
- **Private calendar sync:** 128-bit tokenized `.ics` subscription URL (3 years of explicit all-day events honoring your leap-day rule), rotatable in one click. Works in Google Calendar, Apple Calendar, and Outlook.
- **Bulk import:** Drag-and-drop `.csv` (Google Contacts) or `.ics` (Apple Calendar) on `/link`; server-side parsing, per-row preview (`new` / `duplicate` / `invalid` + reason), then atomic batched commit.
- **Dark/Light UI:** Geist Pixel / Sans / Mono with centralized tokens, View Transitions circle theme reveal, shadcn-style Radix primitives, and four restrained MagicUI accents (HyperText, FlickeringGrid, AnimatedSubscribeButton, ThemeToggler). Clerk's own UI is themed to match.

## Supported Platforms & Targets

| Surface / Target | Status | Minimum Requirements & Notes |
| :--------------- | :----- | :--------------------------- |
| Web / Edge SPA | Supported | Modern Chromium, Firefox, Safari; `notedayof-app.pages.dev` |
| Hono API / Worker | Supported | Cloudflare Workers, `compatibility_date = "2026-12-26"` |
| Cron scheduler | Supported | Cloudflare Cron Trigger `0 * * * *` on `notedayof-api` |
| Calendar subscription | Supported | RFC 5545 `.ics` for Google / Apple / Outlook Calendar |
| Bulk import | Supported | `.csv` and `.ics`, max 512 KB / 500 rows |
| Landing page | Supported | `notedayof.pages.dev` (separate repo `[WIP]`) |
| Custom domain | `[WIP]` | Currently served on `*.pages.dev`; Clerk production instance + DNS needed |
| Mobile app / PWA | `[WIP]` | Responsive web UI works on mobile; no installable PWA yet |

## Quick Start

> **Prerequisites:** [Bun](https://bun.sh) and a Cloudflare account for remote deploys. No API keys are needed to run in local dev mode.

```bash
git clone https://github.com/SalmonTree1/NoteDayOf.git
cd NoteDayOf
bun install

# Optional: copy env templates (leave keys blank for local dev mode)
cp .env.example .env
cp .dev.vars.example .dev.vars

bun run db:migrate:local
bun run dev
```

- Frontend: **http://localhost:5173** (Vite proxies `/api` → `:8787`)
- API: **http://localhost:8787** (`wrangler dev`, local D1)
- Smoke test: `curl http://localhost:5173/api/contacts` → `{"contacts":[]}`

With no Clerk keys configured, local dev mode uses a single `'local'` user and no sign-in. Production fails closed with `503` if `CLERK_SECRET_KEY` is missing.

## Usage

### Web App

1. Open `http://localhost:5173` (or `https://notedayof-app.pages.dev/` in production) and sign in via Clerk.
2. On **Up Next**, click `+ Tier` to manage relationship tiers, then `+ Add contact`, or open **Link** and copy your `/u/<slug>` URL.
3. Drop the link into a group chat — friends submit without signing in.
4. Open **Inbox** to Approve, Merge, or Dismiss submissions.
5. Open any contact to save scratchpad notes, tags, gift ideas, past gifts, reminder overrides, and phone/Telegram details.
6. In **Settings**, choose your IANA timezone, Feb 29 rule, personal slug, private `.ics` calendar URL, and send a test reminder.

### API Request / Response Example

Authenticated private endpoints require `Authorization: Bearer <clerk_session_jwt>` (attached automatically by `src/lib/api.ts`). Public endpoints (`/api/public/*`, `/api/calendar/:token.ics`) do not.

```http
POST /api/contacts HTTP/1.1
Content-Type: application/json
Authorization: Bearer <clerk_session_jwt>

{"name":"Maya Chen","birth_month":12,"birth_day":20,"birth_year":1995,"tier":"Inner Circle","notes":"Oat milk latte, size M"}
```

```json
{ "id": 1 }
```

Bulk import preview (no writes) followed by commit:

```bash
curl -X POST http://localhost:5173/api/contacts/import \
  -H 'Content-Type: application/json' \
  -d '{"filename":"contacts.csv","content":"name,birthday,tier\nMaya Chen,1995-12-20,Friend\n","commit":false}'
# -> {"source":"csv","total":1,"summary":{"new":1,"duplicate":0,"invalid":0},"items":[...]}

# Change "commit":true to insert valid new rows in one D1 batch.
```

## Configuration & Environment Variables

Vite reads `.env` at build time; Wrangler reads `.dev.vars` locally and `wrangler secret put` in production. **Never commit real keys.**

| Variable | Required | Default | Purpose |
| :------- | :------- | :------ | :------ |
| `VITE_CLERK_PUBLISHABLE_KEY` | Production only | — | Clerk client SDK key; omit for local dev mode |
| `VITE_API_URL` | Production only | `""` (Vite `/api` proxy) | Worker origin, e.g. `https://notedayof-api.<subdomain>.workers.dev`; also used to build `.ics` URLs |
| `CLERK_SECRET_KEY` | Production only | — | Verifies session JWTs via Clerk JWKS; absence + non-local host → `503` |
| `CLERK_PUBLISHABLE_KEY` | When secret key set | — | Decoded to derive the expected JWT `iss` |
| `CLERK_JWKS_URL` | Optional | `https://api.clerk.com/v1/jwks` | JWKS override (useful for local JWT testing) |
| `APP_URL` | Production | — | CORS allowlist (comma-separated) and base URL for contact links in reminder emails |
| `APP_ENV` | No | `development` | Set to `production` to force fail-closed auth |
| `RESEND_API_KEY` | For email | — | Resend API key for reminder delivery |
| `RESEND_FROM` | Optional | `NoteDayOf <onboarding@resend.dev>` | Verified sender address; sandbox only delivers to your Resend account email |

Config precedence in production: `wrangler secret` → `.dev.vars` (local only) → defaults. Frontend env vars are baked into `dist/` at `vite build` time.

## Architecture & Project Structure

```text
.
├── index.html                 # SPA entry (Geist fonts loaded via CSS imports)
├── vite.config.ts             # @vitejs/plugin-react, @tailwindcss/vite, /api proxy, .wrangler watch ignore
├── wrangler.toml              # Worker entry, D1 binding "DB", cron "0 * * * *"
├── tsconfig.json              # strict TS + @cloudflare/workers-types
├── package.json               # dev/build/typecheck/db:migrate/deploy scripts
├── scripts/dev.ts             # starts Vite + Wrangler in parallel with clean SIGTERM shutdown
├── images/favicon.svg         # brand mark
├── designs/                   # desktop + mobile design mockups (10 PNGs)
├── migrations/                # 0001_init.sql … 0006_slice4.sql
├── src/                       # React frontend
│   ├── main.tsx, App.tsx      # root, ClerkGate, route switching on window.location.pathname
│   ├── index.css              # ALL color/font tokens (:root dark + [data-theme="light"]), Clerk appearance vars
│   ├── lib/                   # plain functions: api, clerk-appearance, dates, links, nav, types, utils
│   ├── components/            # Shell, Home, FeedParts, AddContactDialog, ConfirmDialog,
│   │                          # TierManagerDialog, ImportBox, ProfileParts
│   │   └── ui/                # shadcn-style Radix primitives + restrained MagicUI accents
│   └── pages/                 # ContactProfilePage, PendingPage, LinkPage, PublicLinkPage, SettingsPage
└── worker/src/                # Hono API on Cloudflare Workers
    ├── index.ts               # mounts middleware + routes + scheduled()
    ├── auth.ts                # Clerk JWT verify (cached JWKS), lazy users upsert, slug/token generation
    ├── middleware.ts          # CORS, security headers, auth, D1 fixed-window rate limiter
    ├── validation.ts          # Zod schemas + @hono/zod-validator wrapper
    ├── dates.ts               # IANA localToday, observedDate (leap rules), UTC-safe day math
    ├── email.ts               # Resend fetch, HTML-escaped template, wish deep links
    ├── calendar.ts            # RFC 5545 builder with escaping + 75-octet folding
    ├── cron.ts                # scheduled() handler: one read, 08:00 filter, claim-before-send
    ├── import.ts              # pure CSV/ICS parsers + row validation
    ├── db/tiers.ts            # raw D1 tier lookup helper
    └── routes/                # contacts, public, tiers, settings, calendar, import
```

- **Data flow:** browser → `api()` (attaches Clerk Bearer token, normalizes `/api`) → CORS + auth middleware → Zod validation → raw `DB.prepare().bind()` / `DB.batch()` → JSON. Public routes bypass Bearer auth by design (`/api/public/*` uses honeypot + D1 rate limit; `/api/calendar/*` uses a 128-bit token).
- **State architecture:** no React Router; `src/App.tsx` switches views on `window.location.pathname` via `history.pushState` + `nav-changed` events. Server is the source of truth; screens hold thin local form/toast state. Timezone and Feb 29 rules come from `users` in D1 and drive both frontend date math and cron.
- **Design boundaries:** AGENTS.md records the ownership split (AI executes scaffolding and localized diffs; the human owns schema, auth/tenancy/security, state edge cases, and scope/UX).

## API Reference

All private routes require a valid Clerk session JWT and scope every query by `user_id`. Validation failures return `400 {"error":"..."}`; missing/foreign resources return `404`.

| Method | Path | Auth | Purpose |
| :----- | :--- | :--- | :------ |
| `GET` | `/api/me` | Bearer | Current user + `devMode` flag |
| `PATCH` | `/api/me/settings` | Bearer | `timezone`, `leap_day_rule`, `slug` (atomic uniqueness guard) |
| `GET` | `/api/contacts` | Bearer | All contacts + tags + completions |
| `POST` | `/api/contacts` | Bearer | Create contact (validates date, tier ownership) |
| `GET` | `/api/contacts/:id` | Bearer | Contact + tags, ideas, gifts, completions |
| `PATCH` | `/api/contacts/:id` | Bearer | Update fields, tags, tier, reminder override |
| `DELETE` | `/api/contacts/:id` | Bearer | Delete contact (cascades child rows) |
| `POST` | `/api/contacts/:id/ideas` | Bearer | Add gift idea |
| `DELETE` | `/api/contacts/ideas/:id` | Bearer | Delete gift idea |
| `POST` | `/api/contacts/:id/gifts` | Bearer | Add past gift with optional year |
| `DELETE` | `/api/contacts/gifts/:id` | Bearer | Delete past gift |
| `POST` | `/api/contacts/:id/complete` | Bearer | Set/unset yearly `order_gift` / `send_wish` |
| `POST` | `/api/contacts/import` | Bearer | `commit:false` preview / `commit:true` batched insert |
| `GET` | `/api/tags` | Bearer | User's tags |
| `DELETE` | `/api/tags/:id` | Bearer | Delete tag everywhere for user |
| `GET` | `/api/tiers` | Bearer | User's tiers |
| `POST` | `/api/tiers` | Bearer | Create tier (`409` on case-insensitive duplicate) |
| `DELETE` | `/api/tiers/:id` | Bearer | Delete tier (`409` if in use by contacts) |
| `GET` | `/api/pending` | Bearer | Pending magic-link submissions |
| `POST` | `/api/pending/:id/approve` | Bearer | Atomic claim → insert contact |
| `POST` | `/api/pending/:id/merge` | Bearer | Append wishlist into target contact's notes |
| `DELETE` | `/api/pending/:id` | Bearer | Dismiss submission |
| `GET` | `/api/public/:slug` | Public | Validate magic-link slug |
| `POST` | `/api/public/:slug` | Public | Submit birthday (Zod + honeypot + 20/hr rate limit) |
| `GET` | `/api/calendar/:token.ics` | Token | Private RFC 5545 calendar feed |
| `POST` | `/api/settings/ics-token/rotate` | Bearer | Revoke old `.ics` URL, issue new 128-bit token |
| `GET` | `/api/settings/reminders` | Bearer | Delivery counts + last 20 `reminder_logs` rows |
| `POST` | `/api/settings/test-reminder` | Bearer | Send one sample email (does not touch `reminder_logs`) |
| `OPTIONS` | any `/api/*` | Public | CORS preflight (`204`) |

**Scheduled (not HTTP):** `scheduled(controller, env, ctx)` → `ctx.waitUntil(runReminders(env))`, hourly `0 * * * *`.

## Database, Migrations & Seed Data

Cloudflare D1 (`notedayof-db`, binding `DB`), SQLite dialect. Apply with `bun run db:migrate:local` or `bun run db:migrate:remote`; apply order is tracked in `d1_migrations`, so **never edit an already-applied migration file** — add a new numbered file instead.

| Migration | What it adds |
| :-------- | :----------- |
| `0001_init.sql` | `contacts` + one seed row (`Maya Chen`, Dec 20, 1995, "Ceramics class, coffee") |
| `0002_slice2.sql` | `phone`, `telegram`, `preferred_channel`; `tags`, `contact_tags`, `gift_ideas`, `past_gifts`, `pending_entries`, `completions`, indexes |
| `0003_tenancy.sql` | `users`, `rate_limits`; deletes pre-tenancy rows; rebuilds `tags` unique per `(user_id, name)`; adds `user_id` columns + indexes |
| `0004_slice23_gaps.sql` | `contacts.tier` (default `'Friend'`), `contacts.reminder_lead_days` |
| `0005_tiers.sql` | `tiers` unique per `(user_id, name)`; seeds 4 defaults for existing users |
| `0006_slice4.sql` | `users.ics_token` + unique index; `reminder_logs` with `UNIQUE(contact_id, year, offset_days)`, status/error/sent_at |

Key tables: `users` (identity, email, slug, timezone, leap day rule, calendar token), `contacts` (birthday, notes, channel details, tier, reminder override), `tags` / `tiers` (user-scoped vocabularies), `gift_ideas`, `past_gifts`, `completions` (yearly action check-offs), `pending_entries`, `reminder_logs` (dedupe + delivery status), `rate_limits`.

- **Seed warning:** `migrations/0001_init.sql` contains an `INSERT` for Maya Chen. Never re-run it as `--file` or you duplicate rows.
- **Backups & retention:** `[WIP]` no automated backup/restore job or retention policy is configured yet; D1 point-in-time restore is available via the Cloudflare dashboard.
- **Local data:** `.wrangler/state/v3/d1` holds the real local database with your rows — never delete `.wrangler/`.

## Development, Testing & Quality

```bash
bun run typecheck          # tsc --noEmit (strict)
bun run build              # vite build
bun run db:migrate:local   # apply migrations to local D1
bun run dev                # Vite :5173 + Wrangler :8787 with clean Ctrl+C shutdown
bun run dev:api            # API only
bun run dev:web            # Frontend only
```

There is **no test runner, ESLint, or Prettier config** in this repo (`[WIP]` add automated tests). Verification is typecheck + build + curl smoke tests:

```bash
# Good + bad input check (local dev mode)
curl -sS -w ' [%{http_code}]\n' http://localhost:5173/api/contacts
curl -sS -w ' [%{http_code}]\n' -X POST http://localhost:5173/api/contacts \
  -H 'Content-Type: application/json' \
  -d '{"name":"Bad","birth_month":true,"birth_day":true}'          # 400 (Zod rejects boolean)
curl -sS -w ' [%{http_code}]\n' -X POST http://localhost:5173/api/contacts \
  -H 'Content-Type: application/json' \
  -d '{"name":"Leap Lie","birth_month":2,"birth_day":29,"birth_year":1995}'  # 400

# Trigger the cron handler locally (Wrangler Local Explorer)
curl -X POST 'http://localhost:8787/cdn-cgi/local/explorer/api/local/scheduled?worker=notedayof-api' \
  -H 'Content-Type: application/json' -d '{"cron":"0 * * * *"}'
```

Style rules live in `AGENTS.md`: 2-space indent / double quotes / semicolons in `src/App.tsx` and pages; single quotes without semicolons in `src/components/ui/*` and `worker/src/*`; match the file being edited.

## Deployment & Infrastructure

Production runs entirely on Cloudflare's free tier ($0 recurring cost aside from any domain you choose to buy):

| Component | Resource / URL |
| :-------- | :------------- |
| Frontend SPA | Cloudflare Pages project `notedayof-app` → `https://notedayof-app.pages.dev/` |
| Landing page | Cloudflare Pages project `notedayof` → `https://notedayof.pages.dev/` (separate repo `[WIP]`) |
| API + Cron | Cloudflare Worker `notedayof-api` → `https://notedayof-api.protikhamidaziz.workers.dev` |
| Database | D1 `notedayof-db` (`dcde8929-a459-466a-9954-f36acfda6c86`) |
| Auth | Clerk development instance (`pk_test_...`) |
| Email | Resend (`RESEND_API_KEY`) |

```bash
bun run db:migrate:remote
wrangler secret put CLERK_SECRET_KEY
wrangler secret put CLERK_PUBLISHABLE_KEY
wrangler secret put RESEND_API_KEY
wrangler secret put APP_URL            # https://notedayof-app.pages.dev
wrangler secret put APP_ENV            # production
bun run deploy:api                     # uploads Worker + activates cron 0 * * * *
VITE_API_URL=https://notedayof-api.<your-subdomain>.workers.dev \
VITE_CLERK_PUBLISHABLE_KEY=pk_live_... bun run deploy:web
```

- `APP_URL` is both the CORS allowlist and the base URL for `/contacts/:id` links in reminder emails. After any app-origin change, update `APP_URL`, redeploy the Worker, and update Clerk allowed origins if using a production instance.
- `deploy:web` builds with `VITE_*` env vars baked in and deploys `dist/` to `notedayof-app` — never to `notedayof` (that's the landing project).
- **CI/CD, preview environments & rollback:** `[WIP]` deployments are manual CLI commands; Cloudflare dashboard deployment history allows instant rollback.

## Security, Privacy & Data Handling

- **Authentication:** Clerk session JWTs verified with `jose` + a module-level cached `createRemoteJWKSet` against `https://api.clerk.com/v1/jwks` using `CLERK_SECRET_KEY`. Verification checks signature, expiry, issuer (derived from `CLERK_PUBLISHABLE_KEY`), and rejects explicit `sts !== 'active'`. Production fails closed with `503` when the secret is missing; local dev mode (`user='local'`) only works on `localhost` / `127.0.0.1`.
- **Tenancy:** every private query filters by `user_id`; `tags` and `tiers` are unique per `(user_id, name)`. Remote resource creation is gated by ownership (`INSERT ... SELECT ... FROM contacts WHERE id = ? AND user_id = ?`), avoiding TOCTOU races.
- **Transport & headers:** CORS reflects only allowlisted origins (`localhost:5173`, `127.0.0.1:5173`, `APP_URL`); responses set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cache-Control: no-store`.
- **Public abuse protection:** `/u/:slug` has a hidden honeypot field (`website`) and a D1 fixed-window rate limit of 20 submissions/hour keyed on Cloudflare's `CF-Connecting-IP` + slug (never spoofable `X-Forwarded-For`). 429 responses give clear form feedback.
- **Calendar privacy:** the `.ics` URL contains a 128-bit random token and is unauthenticated by design (calendar apps cannot send Bearer headers). Anyone with the token can see the feed's names, dates, tiers, and notes excerpts; rotate immediately via `POST /api/settings/ics-token/rotate` to revoke the old URL.
- **Email safety:** all user-supplied strings are HTML-escaped before entering the Resend template.
- **Telemetry & AI:** no analytics, no trackers, no LLM calls, no third-party data sharing. Deleting a contact cascades its tags, ideas, gifts, and completions.
- **Disclosure contact:** `[WIP]` no `SECURITY.md` yet — report vulnerabilities privately via [GitHub issues](https://github.com/SalmonTree1/NoteDayOf/issues) or the maintainer's GitHub profile. `authorizedParties` hardening is `[WIP]` for a future custom domain.

## Troubleshooting & FAQ

| Symptom | Cause & Fix |
| :------ | :---------- |
| `Unexpected token '<'` on a frontend action | Vite only proxies `/api`; all calls go through `src/lib/api.ts`, which normalizes paths. Don't call `fetch("/contacts")` directly. |
| Local dev shows no sign-in | `.env` / `.dev.vars` keys are blank → local dev mode with a single `'local'` user. Expected. |
| `503 Authentication is not configured` in production | `CLERK_SECRET_KEY` missing; set via `wrangler secret put CLERK_SECRET_KEY` and redeploy. |
| `500 Clerk publishable key is missing` | When `CLERK_SECRET_KEY` is set, `CLERK_PUBLISHABLE_KEY` is required to verify JWT issuer. Set it or `CLERK_JWKS_URL`. |
| CORS preflight `204` with no `Access-Control-Allow-Origin` | Origin not in `APP_URL`. Run `wrangler secret put APP_URL` and `bun run deploy:api`. |
| "Send test email" disabled / reminders never arrive | User has no `email` claim in their Clerk session; add an email to the Clerk account. Also check `RESEND_API_KEY`. |
| Test email only arrives at my own inbox | `RESEND_FROM` defaults to sandbox `onboarding@resend.dev`. Set a verified domain via `wrangler secret put RESEND_FROM`. |
| Duplicate Maya Chen rows | `0001_init.sql` seeds one row; never re-run it as `--file`. Clean duplicates via `wrangler d1 execute ... --local/--remote`. |
| `wrangler pages project create` deployed a stray Worker | On Wrangler 4.177 inside a repo with `wrangler.toml`, Pages delegation can deploy a Worker. Projects `notedayof-app` and `notedayof` already exist — just use `deploy:web` / `pages deploy`. |
| Clerk modal renders light in dark mode | Clerk is themed via JS `appearance.variables` referencing `src/index.css` tokens (Tailwind v4's CSS minifier strips unused `--clerk-*` properties from `:root`). Don't move them to CSS-only. |
| Build warning about >500 kB JS chunk | Clerk + Framer Motion + Radix in one chunk; non-fatal, code-splitting is `[WIP]`. |
| `Cannot add a UNIQUE column` during migration | SQLite limitation; enforce uniqueness with `CREATE UNIQUE INDEX` (as done in `0006_slice4.sql`). |
| All local public submissions hit 429 | Local Wrangler has no `CF-Connecting-IP`, so all share the `unknown` bucket. Production behind Cloudflare sets the real IP. |

Diagnostics: inspect local D1 with `bunx wrangler d1 execute notedayof-db --local --command "SELECT * FROM contacts;"` and remote with `--remote`. Worker logs: `bunx wrangler tail notedayof-api`.

## Roadmap & Known Limitations

**Shipped (Slices 1–5):**
- [x] Slice 1 — Hono + D1 + raw SQL + contacts CRUD (including `DELETE /api/contacts/:id`, intentionally pulled forward from Slice 5)
- [x] Slice 2 — Magic link, Pending approve/merge, tags, Gift Vault, scratchpad, tiers, reminder overrides, check-offs, one-tap wish launcher
- [x] Slice 3 — Clerk JWT auth + `user_id` tenancy, Settings, CORS, D1 rate limit
- [x] Slice 4 — Hourly cron, `reminder_logs` dedupe, Resend emails, private tokenized `.ics` feed, test send + delivery status
- [x] Slice 5 — CSV/ICS drag-and-drop import with preview/commit, honeypot + rate-limit feedback, Feb 29 leap indicator, architecture write-up

**Explicitly out of MVP (will build in future if this goes well):**
- [ ] AI-powered gift recommendations
- [ ] Multiplayer group gift voting links
- [ ] Relationship streaks / "Spotify Wrapped" recaps
- [ ] Native two-way Google Calendar OAuth event pushing

**Known limitations / `[WIP]`:**
- `[WIP]` `RESEND_FROM` still uses Resend's sandbox sender until a domain is verified.
- `[WIP]` Custom domain (`notedayof.com` + `app.notedayof.com`) and Clerk production instance not configured.
- `[WIP]` Automated test suite, CI, lint, and formatting config do not exist.
- `[WIP]` D1 backup/restore automation and retention policy.
- `[WIP]` PWA / offline support and JS code-splitting.
- Resend's free tier has a 100/day email cap (ample for a personal app).
- The rate limiter uses a non-atomic fixed window; a burst at the window boundary can slightly exceed 20/hour.

## Contributing & Support

1. Read `AGENTS.md` before changing code — schema/SQL, auth/tenancy/security, state edge cases, and scope/UX decisions require discussion first.
2. Open an issue for non-trivial changes or architecture shifts: https://github.com/SalmonTree1/NoteDayOf/issues
3. Branch from `main`, keep diffs scoped, and run `bun run typecheck && bun run build` before submitting a PR with screenshots for UI changes.
4. Never commit `.env`, `.dev.vars`, `.wrangler/`, `TIL.md`, `PLAN.md`, or `TEMPLATE.md`.

- **Maintainer:** [@SalmonTree1](https://github.com/SalmonTree1)
- **Support / bug reports:** [GitHub Issues](https://github.com/SalmonTree1/NoteDayOf/issues)
- `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md`: `[WIP]`

## License & Acknowledgments

- **License:** MIT — see [LICENSE](./LICENSE).
- **Built with:** React 19, Vite, Tailwind v4, Geist fonts, Hono, Zod + `@hono/zod-validator`, `jose`, Cloudflare Workers/D1/Cron/Pages, Clerk, Resend, Radix UI primitives styled shadcn-style, and restrained MagicUI accents (HyperText, FlickeringGrid, AnimatedSubscribeButton, ThemeToggler).

[Back to top](#readme-top)
