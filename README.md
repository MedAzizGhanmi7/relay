# Relay

**The shift ends. Nothing gets lost.**

Relay is a shift-handoff log for small teams. One active handoff per workspace,
receipts when the incoming shift acknowledges an item, automatic carry-forward
of unresolved work, and an append-only activity log.

> **Live:** https://relay-chi-neon.vercel.app
>
> **Status:** Day 1 of 7 — product spec, Postgres schema, auth, workspace
> creation, the workspace empty-state dashboard, and the Neon + Vercel
> production deployment are done. Handoffs, invites, and item actions are
> scheduled in [`docs/backlog.md`](docs/backlog.md).

## Stack

- **Next.js 16.5** (App Router, React 19, Server Actions) + **TypeScript strict**
- **Tailwind CSS v4** with warm paper / ink / forest / signal-orange design tokens
- **Better Auth 1.7** (email + password, `nextCookies`, Drizzle adapter)
- **Drizzle ORM 0.45** with generated SQL migrations
- **Postgres everywhere:** PGlite locally (`.data/relay`), **Neon** in production
- **Zod 4** validation, **Vitest 5** unit/integration tests, **Playwright** smoke test

Read more: [`docs/product-spec.md`](docs/product-spec.md) ·
[`docs/architecture.md`](docs/architecture.md) ·
[`docs/backlog.md`](docs/backlog.md)

## Quick start

Requirements: Node 20.9+ (Node 24 recommended), npm.

```bash
npm install
cp .env.example .env.local
# Fill BETTER_AUTH_SECRET:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm run db:migrate
npm run dev
```

Open http://localhost:3000. Leave `DATABASE_URL` empty to use local PGlite —
no Postgres install needed. Data persists in `./.data/relay`.

## Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `BETTER_AUTH_URL` | locally | `http://localhost:3000`. Optional on Vercel (falls back to `https://$VERCEL_URL`); set it when a custom domain is attached. |
| `BETTER_AUTH_SECRET` | yes | 32+ random bytes as hex. Different value per environment. |
| `DATABASE_URL` | production | Neon **pooled** Postgres URL. Empty → local PGlite. |
| `PGLITE_DATA_DIR` | no | Override local data directory (default `.data/relay`; tests use `memory://`). |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Next dev server (Turbopack). |
| `npm run build` / `npm start` | Production build and serve. |
| `npm run lint` | ESLint (Next flat config). |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm test` | Vitest unit + PGlite integration tests. |
| `npm run test:e2e` | Build, then run the Playwright smoke test (needs `npx playwright install chromium` once, or `PLAYWRIGHT_CHANNEL=chrome` to reuse installed Chrome). |
| `npm run db:generate` | Generate SQL migration from `src/db/schema` into `drizzle/`. |
| `npm run db:migrate` | Apply migrations to PGlite or `DATABASE_URL`. |

## How it works (Day 1 slice)

1. **Landing page** (`/`) explains the product with a hand-built handoff preview.
2. **Sign up** (`/sign-up`) validates with Zod, creates the user + session via
   Better Auth, and redirects to `/onboarding`.
3. **Onboarding** (`/onboarding`) names the workspace. One transaction inserts
   the workspace, the owner membership, and a `workspace.created` activity
   record. Signed-in users with a workspace are redirected to theirs.
4. **Workspace dashboard** (`/app/[slug]`) is gated by a membership join; missing
   or unauthorized workspaces return 404. It shows the empty handoff state,
   setup progress, and workspace details.
5. **Sign out / sign in** (`/sign-in`) returns users to their first workspace.

## Project structure

```
drizzle/                 SQL migrations
scripts/migrate.ts       migration runner (PGlite or Neon)
docs/                    product spec, architecture, backlog
src/app/                 routes: landing, (auth), onboarding, app/[slug], actions, api/auth
src/components/          brand, ui, auth, onboarding, app shell, marketing
src/db/                  lazy database singleton + Drizzle schema
src/lib/                 auth, session, validation, slug, activity, form state, utils
src/server/              workspace services + tenant gate
```

## Deploying

Production is **https://relay-chi-neon.vercel.app** (Vercel project `aziz-3ee0/relay`)
backed by Neon project `odd-river-73097195` (linked through `neon.ts`; `.neon`
holds the project/branch mapping and is gitignored).

1. `DATABASE_URL` (pooled Neon) and `BETTER_AUTH_SECRET` (fresh 64-hex value)
   are stored as Vercel Production + Preview environment variables.
   `BETTER_AUTH_URL` is left unset so auth derives `https://$VERCEL_URL`; set it
   explicitly once a custom domain exists.
2. Migrations are applied to Neon from a machine with `DATABASE_URL` in
   `.env.local`: `npm run db:migrate` (pull the Neon env with `neon env pull`
   or `vercel env pull` if needed).
3. Deploys are automatic: the Vercel project is connected to
   `MedAzizGhanmi7/relay` on GitHub, so pushes to `main` ship to production and
   pull requests get preview URLs. Manual deploy remains available with
   `vercel --prod`.
4. When schema changes: `npm run db:generate`, commit the SQL, then
   `npm run db:migrate` against Neon before/with the deploy.
