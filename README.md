# note day of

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

- `.dev.vars` (copy from `.dev.vars.example`): `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `APP_URL`, `APP_ENV`
- `.env` (copy from `.env.example`): `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_API_URL`

## Database

```bash
bun run db:migrate:local    # apply migrations/*.sql to local D1
bun run db:migrate:remote   # apply to production D1
```

All private tables are scoped by `user_id`; `tags` is unique per `(user_id, name)`.
`contacts.tier` is one of `Inner Circle | Family | Friend | Work`; `contacts.reminder_lead_days` is `NULL` (default 14d), `0` (mute), or a positive day count.

## Deploy (Cloudflare Pages + Worker)

```bash
bun run db:migrate:remote
wrangler secret put CLERK_SECRET_KEY
wrangler secret put CLERK_PUBLISHABLE_KEY
wrangler secret put APP_URL            # https://your-pages-domain.pages.dev
wrangler secret put APP_ENV            # production
bun run deploy:api
VITE_API_URL=https://notedayof-api.<your-subdomain>.workers.dev \
VITE_CLERK_PUBLISHABLE_KEY=pk_live_... bun run deploy:web
```

`APP_URL` is the CORS allowlist for production; dev allows `http://localhost:5173`.

## Where things live

- `src/` — React + Tailwind + Geist fonts (Vite), `src/lib/api.ts` attaches the Clerk bearer token
- `worker/src/auth.ts`, `worker/src/middleware.ts` — jose JWKS verification, lazy users upsert, CORS, D1 rate limiting
- `worker/src/index.ts`, `worker/src/routes/` — Hono API, every private query scoped by `user_id`
- `migrations/` — D1 SQL migrations
