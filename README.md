# Relay

**The shift ends. Nothing gets lost.**

Relay is a shift-handoff log for small teams. One active handoff per workspace,
receipts when the incoming shift acknowledges an item, automatic carry-forward
of unresolved work, and an append-only activity log.

> **Live demo:** https://relay-chi-neon.vercel.app
>
> **Status:** Day 7 of 7 — complete. The live deployment runs Next.js 16 on
> Vercel with Neon Postgres. See [`docs/case-study.md`](docs/case-study.md) for
> the engineering write-up.

## Try the demo

A deterministic demo workspace is seeded with two accounts, two handoffs that
show carry-forward, mixed item states, notifications, and an activity history
that tells the whole shift story.

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| Owner | Maya Chen | `maya@bluebird.demo` | `relay-demo-2026` |
| Member | Sam Rivera | `sam@bluebird.demo` | `relay-demo-2026` |

These credentials exist **for the demo workspace only**. Sign in as Maya to see
the owner view (settings, pending invites, unread notifications) or as Sam to
see the member view and the handoffs Sam acknowledged and carried forward. In
the live deployment the demo workspace is shared, so treat it as a sandbox.

### Walkthrough

A 60–90 second screen recording of the core loop — sign up, invite a teammate,
write a handoff, acknowledge an item, carry it forward — is in
[`docs/demo/relay-walkthrough.webm`](docs/demo/relay-walkthrough.webm).

1. Open the landing page and start a workspace.
2. Sign up as Maya, name the workspace "Bluebird Cafe — Downtown".
3. Copy a single-use invite link from **Team** and open it in a second browser
   profile; sign up as Sam and accept.
4. Maya writes **Evening → Morning** with three items: fridge reading 9°C
   (high), pastry delivery short two trays (medium), blender blade cracked (low).
5. Sam acknowledges the pastry item, resolves the fridge item, and leaves the
   blender open. Maya gets notifications for Sam's actions.
6. Maya writes **Morning → Evening**. The blender item carries forward with its
   origin linked; the completed handoff keeps the resolved item and shows the
   carried one with a forward link. The activity feed tells the whole story.

### Screenshots

Real captures from the seeded demo workspace (not mockups):

| Landing | Workspace overview |
| --- | --- |
| ![Relay landing page](docs/screenshots/landing.png) | ![Workspace overview with active handoff](docs/screenshots/overview.png) |

| Handoff with carried-forward items | Activity feed |
| --- | --- |
| ![Handoff detail showing carried-forward items and receipts](docs/screenshots/handoff.png) | ![Append-only activity feed](docs/screenshots/activity.png) |

## Stack

- **Next.js 16.5** (App Router, React 19, Server Actions) + **TypeScript strict**
- **Tailwind CSS v4** with warm paper / ink / forest / signal-orange design tokens
- **Better Auth 1.7** (email + password, `nextCookies`, Drizzle adapter,
  database-backed rate limiting)
- **Drizzle ORM 0.45** with generated SQL migrations
- **Postgres everywhere:** PGlite locally (`.data/relay`), **Neon** in production
- **Zod 4** validation, **Vitest 5** unit/integration tests, **Playwright**
  end-to-end and axe accessibility tests

Read more: [`docs/product-spec.md`](docs/product-spec.md) ·
[`docs/architecture.md`](docs/architecture.md) ·
[`docs/case-study.md`](docs/case-study.md) ·
[`docs/backlog.md`](docs/backlog.md)

## Quick start

Requirements: Node 20.9+ (Node 24 recommended), npm.

```bash
npm install
cp .env.example .env.local   # optional locally; set BETTER_AUTH_SECRET if you copy it
npm run db:migrate
npm run db:seed:demo         # loads the deterministic demo workspace + accounts
npm run dev
```

Open http://localhost:3000. Leave `DATABASE_URL` empty to use local PGlite —
no Postgres install needed. Data persists in `./.data/relay`. Skip
`db:seed:demo` if you want to start from an empty database and create your own
workspace instead.

That sequence reproduces the demo locally: `db:migrate` applies every SQL
migration, `db:seed:demo` resets and reloads the demo workspace, and `npm run
dev` serves it. Without a `.env.local`, local development uses a fixed
development-only auth secret; production always requires
`BETTER_AUTH_SECRET`.

### How the demo seed stays safe

`npm run db:seed:demo` targets local PGlite by default and **refuses to run if
`DATABASE_URL` is set** unless `ALLOW_SEED=1` is passed explicitly. Because
`.env.local` is loaded automatically, a machine with a Neon URL in `.env.local`
will get the refusal message until it either clears `DATABASE_URL` or opts in:

```bash
# Local PGlite (typical):
DATABASE_URL= npm run db:seed:demo

# Explicitly reset the demo workspace in a remote database:
ALLOW_SEED=1 npm run db:seed:demo
```

## Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `BETTER_AUTH_URL` | locally | `http://localhost:3000`. Optional on Vercel (falls back to `https://$VERCEL_URL`); set it when a custom domain is attached. |
| `BETTER_AUTH_SECRET` | yes in production | 32+ random bytes as hex. Different value per environment. Development falls back to a local-only secret. |
| `DATABASE_URL` | production | Neon **pooled** Postgres URL. Empty → local PGlite. |
| `PGLITE_DATA_DIR` | no | Override local data directory (default `.data/relay`; tests use `memory://`). |
| `ALLOW_SEED` | no | Set to `1` to let `db:seed:demo` touch a configured `DATABASE_URL`. |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Next dev server (Turbopack). |
| `npm run build` / `npm start` | Production build and serve. |
| `npm run lint` | ESLint (Next flat config). |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm test` | Vitest unit + PGlite integration tests (validation, slug, next-path, activity formatting, workspaces, invites, handoffs, item lifecycle, notifications, activity feed, rate limiting, Better Auth limits, demo seed). |
| `npm run test:e2e` | Build, then run the Playwright journeys (smoke, invites, handoffs, item lifecycle, activity/history, notifications, settings/account, and axe accessibility scans). Needs `npx playwright install chromium` once, or `PLAYWRIGHT_CHANNEL=chrome` to reuse installed Chrome. |
| `npm run db:generate` | Generate SQL migration from `src/db/schema` into `drizzle/`. |
| `npm run db:migrate` | Apply migrations to PGlite or `DATABASE_URL`. |
| `npm run db:seed:demo` | Reset and seed the deterministic demo workspace (see above). |

## How it works

1. **Landing page** (`/`) explains the product with a hand-built handoff
   preview, an Open Graph image generated at `/opengraph-image`, and
   per-page metadata.
2. **Sign up** (`/sign-up`) validates with Zod, creates the user + session via
   Better Auth, and redirects to `/onboarding` (or to a validated relative
   `next` destination, e.g. an invite link).
3. **Onboarding** (`/onboarding`) names the workspace. One transaction inserts
   the workspace, the owner membership, and a `workspace.created` activity
   record. Signed-in users with a workspace are redirected to theirs.
4. **Workspace dashboard** (`/app/[slug]`) is gated by a membership join; missing
   or unauthorized workspaces return 404. It shows the empty handoff state (or
   the active handoff card with title, summary, and open/acknowledged/resolved
   counts), the getting-started checklist, the five most recent activity
   entries, and workspace details.
5. **Team & invites** (`/app/[slug]/team`) lists members with roles and join
   dates. Owners pick a role (member or owner) and generate a single-use link;
   only the SHA-256 hash of the 32-byte token is stored, so the link is shown
   once. Links expire after 7 days and log `member.invited`.
6. **Invite landing** (`/invite/[token]`) sends signed-out visitors through
   sign-in or sign-up (preserving a validated `next` path, never an off-site
   redirect). Accepting runs in one transaction: validate hash, not accepted,
   not expired, not already a member, insert the membership with the
   invitation's own role, mark it accepted, and log `member.joined`. Reused,
   expired, invalid, and already-member cases each show an explicit state.
7. **Handoffs** (`/app/[slug]/handoffs`, `/handoffs/new`, `/handoffs/[id]`)
   lets any member write a shift handoff: a title, optional summary, and 1–50
   items with details, priority, owner, and due time. Creating a handoff runs in
   one transaction: lock the current active handoff, complete it, copy every
   `open` or `acknowledged` item into the new handoff as `open` (linked via
   `carried_from_item_id`, preserving owner/priority/details/due), mark the old
   copies `carried_forward`, leave `resolved` items behind, and log
   `handoff.created`, `handoff.completed`, and `item.carried_forward`. A partial
   unique index allows only one active handoff per workspace; a losing
   concurrent create returns a friendly conflict message.
8. **Item lifecycle** (`/app/[slug]/handoffs/[id]`) shows items grouped by
   status with receipts (“Maya Chen acknowledged at …”), a carried-from link to
   the originating handoff, a forward “Carried into Handoff #N” link on
   completed handoffs, and only the actions valid for the current state:
   `open` → Acknowledge or Resolve, `acknowledged` → Resolve, `resolved` →
   Reopen. Every transition is re-validated server-side inside one transaction
   (handoff then item locked `FOR UPDATE`, status guard in the `UPDATE`)
   and appends an activity record: invalid transitions, completed handoffs,
   non-members, and cross-workspace ids write nothing and return friendly
   errors. Reopen clears both receipts for a clean open item. The active
   handoff also has an inline add-item form that creates an `open` item
   (validated by the same Zod schema, owner must be a workspace member) and logs
   `item.created`; completed handoffs stay read-only with a clear banner, no
   action buttons, and no add form. The handoffs index pins the active handoff
   first and lists completed ones newest-first with creator and resolved /
   carried counts.
9. **Activity feed** (`/app/[slug]/activity`) is a members-only, paginated
   (`?page=`, 20 per page) newest-first view of `activity_log`. Every action
   type is rendered as a human sentence with the actor's initials, relative and
   absolute timestamps, and links to the handoffs or team page it references.
   Metadata is read defensively with safe fallbacks for missing fields, former
   members, or unknown actions. Page, overview, and handoff views read live
   database state on every request.
10. **Notifications** (`/app/[slug]/notifications`) are written in the same
    transaction as the action that triggers them. Acknowledging, resolving, or
    reopening an item notifies the original author (walking the carry-forward
    chain back to the first copy) unless they acted on their own item; each
    new handoff notifies the original author of every carried item once. The
    header bell shows a server-rendered unread count refreshed via
    `router.refresh()`; opening the inbox marks the caller's notifications read
    (plus an explicit **Mark all read** button).
11. **Workspace settings** (`/app/[slug]/settings`) shows workspace details to
    every member. Owners can rename the workspace (slug unchanged, logged as
    `workspace.renamed`, reflected in the sidebar and page titles) and rotate
    or revoke pending invite links (old links stop working immediately; a
    rotated link is shown once). Role changes and member removal guard against
    demoting or removing the last owner.
12. **Account** (`/account`) lets any signed-in user change their display name,
    change their password (current password checked by Better Auth, other
    sessions signed out, this one kept), or sign out of all sessions.

## Architecture summary

```
Browser (React 19 Server/Client Components)
   │  Server Actions + route handlers (Next.js App Router)
   ▼
Typed services in src/server/*     ← auth, membership, state transitions, activity log
   │  every mutation in one Postgres transaction
   ▼
Drizzle ORM schema (src/db/schema) ← 13 tables, 4 SQL migrations
   │  PGlite locally / Neon serverless pool in production
   ▼
Postgres (single source of truth for data, rate limits, and activity history)
```

**Key decisions and tradeoffs**

- **One active handoff per workspace** is enforced twice: a partial unique index
  (`WHERE status = 'active'`) in Postgres and a `FOR UPDATE` lock on the active
  row in the create transaction. The index guarantees the invariant even if two
  requests race; the lock turns the conflict into a friendly message.
- **Carry-forward is part of handoff creation**, not a background job. Completing
  the old handoff, marking unresolved items `carried_forward`, inserting linked
  copies, writing notifications, and writing activity rows all happen in one
  transaction. If any step fails, nothing moves.
- **Item transitions are optimistic-checked inside row locks**: lock the handoff
  then the item, verify membership and that the handoff is still active, and
  update with a status guard (`WHERE status IN (...)`). Invalid transitions and
  cross-workspace IDs write nothing.
- **Postgres everywhere** keeps local development close to production: PGlite
  runs the same migrations and SQL semantics in-process, while production uses
  `@neondatabase/serverless` with a pooled connection. No separate test database
  is needed.
- **Auth and rate limits live in Postgres too.** Better Auth uses its built-in
  3-per-10s auth limits backed by the `rate_limit` table so limits hold across
  serverless instances; invite acceptance (a server action, outside Better
  Auth's HTTP limiter) uses an atomic fixed-window upsert in `action_rate_limit`
  keyed by a SHA-256 hash of the client IP.
- **No email delivery dependency.** Invitations are copy-paste single-use links;
  only the token hash is stored, and the raw token is shown once.

## Hardening and accessibility (Day 7)

- **Rate limiting:** Better Auth built-in limits (100 requests / 10s global,
  3 requests / 10s for sign-in, sign-up, change-password, change-email) with
  database storage in production; a DB-backed 10-per-10-minute limiter on invite
  acceptance that fails open if the counter store is unavailable and never
  stores raw IPs.
- **Error handling:** every server action maps Zod issues to field errors and
  wraps uncaught database/service reads so raw errors never reach the UI.
- **Resilience UI:** `loading.tsx` skeletons for the workspace, handoff, and
  account routes; `error.tsx` boundaries at the root and workspace level (with
  `retry()`), plus `global-error.tsx` for root-layout failures; a friendly root
  `not-found.tsx` and a workspace-scoped `not-found.tsx`.
- **Accessibility:** axe scans (WCAG 2.0/2.1/2.2 A + AA) run in Playwright over
  public and signed-in pages; contrast tokens were adjusted, the account menu
  exposes its visible text, count groups use valid description-list markup, the
  landing page opens with a visible-on-focus skip link, and `prefers-reduced-motion`
  disables entrance animations.
- **Security checklist:** auth cookies are `Secure` in production because the
  production base URL is HTTPS; no secrets are read by client components; every
  server action re-checks workspace membership; item actions scope the item to
  the handoff named in the URL and re-verify inside row locks (no IDOR).

## Project structure

```
drizzle/                 4 SQL migrations + Drizzle metadata
scripts/migrate.ts       migration runner (PGlite or Neon)
scripts/seed-demo.ts     demo seed CLI (refuses DATABASE_URL unless ALLOW_SEED=1)
docs/                    product spec, architecture, backlog, case study, demo assets
e2e/                     Playwright journeys + axe accessibility scans
src/app/                 routes: landing, (auth), onboarding, invite/[token], app/[slug], account, actions, api/auth, opengraph-image
src/components/          brand, ui, auth, onboarding, team, handoffs, activity, notifications, settings, account, app shell + nav, marketing
src/db/                  lazy database singleton + Drizzle schema (13 tables)
src/lib/                 auth, session, validation, next-path, slug, activity, activity-format, notification-format, form state, utils
src/server/              workspace, invite, handoff, handoff-item, notification, activity, rate-limit, demo-seed services, tenant gate, request origin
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
   pull requests get preview URLs.
4. To reset the live demo workspace: `ALLOW_SEED=1 npm run db:seed:demo`
   (only when `.env.local` points at the production Neon database).
