# note day of

A calm, single-column birthday tracker: capture people via a zero-login magic link, keep context notes and a gift vault, and act in one tap with pre-written wishes.

## Run locally

```bash
bun install
bun run db:migrate:local
bun run dev
```

- Frontend: http://localhost:5173 (`src/`)
- API: http://localhost:8787 (`worker/src/index.ts`), proxied at `/api`
- With no Clerk keys set, local dev mode uses a single `'local'` user and no sign-in. Production fails closed with `503` if `CLERK_SECRET_KEY` is missing.

## Environment

- `.dev.vars` (copy from `.dev.vars.example`): `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `APP_URL`, `APP_ENV`, `RESEND_API_KEY`, `RESEND_FROM`
- `.env` (copy from `.env.example`): `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_API_URL`

## Database

```bash
bun run db:migrate:local    # apply migrations/*.sql to local D1
bun run db:migrate:remote   # apply to production D1
```

All private tables are scoped by `user_id`; `tags` and `tiers` are unique per `(user_id, name)`.
`contacts.tier` references a user's tier name; `contacts.reminder_lead_days` is `NULL` (default 14d), `0` (mute), or a positive day count.
`users.ics_token` is a 128-bit random secret for the private calendar feed; `reminder_logs` has `UNIQUE(contact_id, year, offset_days)` for idempotent delivery.

## Reminders & calendar (Slice 4)

- **Cron:** `wrangler.toml` schedules `0 * * * *`. `scheduled()` calls `worker/src/cron.ts`: one D1 read joins contacts, users, and current-year logs; the Worker filters to users whose IANA local hour is `08`; Feb 29 follows the user's `leap_day_rule`.
- **Dedupe:** `INSERT OR IGNORE INTO reminder_logs` claims `(contact_id, year, offset_days)` *before* calling Resend, so overlapping cron ticks cannot double-send. Status becomes `sent` or `failed` (with the error) and is visible in Settings.
- **Email:** `worker/src/email.ts` calls Resend with a context scratchpad excerpt, age turning, and a one-click `wa.me` / `t.me` / `sms:` wish link. `RESEND_FROM` defaults to Resend's `onboarding@resend.dev` sandbox (delivers only to your Resend account email) until you set a verified domain. Users without a Clerk email are skipped; Settings shows a warning.
- **Calendar:** `GET /api/calendar/:token.ics` is unauthenticated by design (the token is the credential) and emits three years of RFC 5545 all-day events honoring the leap-day rule. `POST /api/settings/ics-token/rotate` revokes the old URL immediately.

## Bulk import & abuse protection (Slice 5)

- `POST /api/contacts/import` parses raw `.csv` or `.ics` text on the server (`worker/src/import.ts`, max 512 KB / 500 rows). `commit: false` returns a per-row preview (`new` / `duplicate` / `invalid` with reasons); `commit: true` inserts valid new rows in one D1 `.batch()`. Duplicates match `(name, birth_month, birth_day)`.
- CSV accepts `name` (or `first name` + `last name`), `birthday` (`YYYY-MM-DD`, `MM/DD/YYYY`, `--MM-DD`) or `birth month`/`birth day`/`birth year`, plus optional `notes`, `phone`, `telegram`, `tier`.
- `/u/:slug` uses a hidden honeypot field and a D1 fixed-window rate limit (20/hour per `CF-Connecting-IP` + slug). The public form shows clear 429 feedback; Settings/Link note the protection.

## Deploy (Cloudflare Pages + Worker)

```bash
bun run db:migrate:remote
wrangler secret put CLERK_SECRET_KEY
wrangler secret put CLERK_PUBLISHABLE_KEY
wrangler secret put RESEND_API_KEY
wrangler secret put APP_URL            # https://your-pages-domain.pages.dev
wrangler secret put APP_ENV            # production
bun run deploy:api
VITE_API_URL=https://notedayof-api.<your-subdomain>.workers.dev \
VITE_CLERK_PUBLISHABLE_KEY=pk_live_... bun run deploy:web
```

`APP_URL` is the CORS allowlist for production; dev allows `http://localhost:5173`. The hourly cron trigger in `wrangler.toml` is activated automatically on Worker deploy.

## Where things live

- `src/` — React + Tailwind + Geist fonts (Vite); `src/lib/api.ts` attaches the Clerk bearer token and normalizes `/api` paths
- `worker/src/auth.ts`, `worker/src/middleware.ts` — cached jose JWKS verification, lazy users upsert, CORS, D1 rate limiting
- `worker/src/cron.ts`, `worker/src/email.ts`, `worker/src/calendar.ts`, `worker/src/import.ts`, `worker/src/dates.ts` — pure Worker domain logic
- `worker/src/index.ts`, `worker/src/routes/` — Hono API, every private query scoped by `user_id`
- `migrations/` — D1 SQL migrations

## Trade-offs / portfolio notes

- **Raw D1 SQL + Zod over an ORM:** zero build step, minimal bundle, explicit tenancy predicates on every query.
- **One batched read + Worker-side timezone filter:** SQLite has no IANA timezone tables; doing the `08:00` check in JS keeps the cron to one query and respects DST per user.
- **Claim-before-send log:** at-least-once email delivery is unacceptable for birthdays; `INSERT OR IGNORE` with a UNIQUE key gives idempotency without distributed locks.
- **Tokenized `.ics` over OAuth push:** calendar apps only need a subscribe URL; native two-way Google Calendar OAuth is explicitly out of MVP scope.
