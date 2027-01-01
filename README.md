# Relay

**The shift ends. Nothing gets lost.**

Relay is a shift-handoff log for small teams. One active handoff per workspace,
receipts when the incoming shift acknowledges an item, automatic carry-forward
of unresolved work, and an append-only activity log.

> **Live:** https://relay-chi-neon.vercel.app
>
> **Status:** Day 6 of 7 — production deployment on Neon + Vercel, auth and
> workspace creation, single-use invite links, the Team page, handoffs
> (create, supersede, carry forward, detail + index), item lifecycle
> (acknowledge, resolve, reopen, add mid-shift, receipts, carried-from links),
> handoff history with forward carry links, the paginated activity feed, the
> overview's live recent activity, in-app notifications with an unread bell,
> workspace settings (rename, invite rotate/revoke, details for every member),
> and account basics (display name, password change, sign out of all sessions)
> are done. Day 7 hardening and docs are tracked in
> [`docs/backlog.md`](docs/backlog.md).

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
| `npm test` | Vitest unit + PGlite integration tests (validation, slug, next-path, activity formatting, workspaces, invites, handoffs, item lifecycle, notifications, activity feed). |
| `npm run test:e2e` | Build, then run the Playwright smoke, invite, handoff, item-lifecycle, activity/history, notifications, and settings/account journeys (needs `npx playwright install chromium` once, or `PLAYWRIGHT_CHANNEL=chrome` to reuse installed Chrome). |
| `npm run db:generate` | Generate SQL migration from `src/db/schema` into `drizzle/`. |
| `npm run db:migrate` | Apply migrations to PGlite or `DATABASE_URL`. |

## How it works (Days 1–6)

1. **Landing page** (`/`) explains the product with a hand-built handoff preview.
2. **Sign up** (`/sign-up`) validates with Zod, creates the user + session via
   Better Auth, and redirects to `/onboarding` (or to a validated relative
   `next` destination, e.g. an invite link).
3. **Onboarding** (`/onboarding`) names the workspace. One transaction inserts
   the workspace, the owner membership, and a `workspace.created` activity
   record. Signed-in users with a workspace are redirected to theirs.
4. **Workspace dashboard** (`/app/[slug]`) is gated by a membership join; missing
   or unauthorized workspaces return 404. It shows the empty handoff state (or
   the active handoff card with title, summary, and open/acknowledged/resolved
   counts), the getting-started checklist that checks off each finished step,
   the five most recent activity entries with a link to the full feed, and
   workspace details.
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
   members, or unknown actions — raw JSON is never shown, and referenced
   handoffs are resolved only inside the same workspace. Page, overview, and
   handoff views read live database state on every request.
10. **Notifications** (`/app/[slug]/notifications`) are written in the same
    transaction as the action that triggers them. Acknowledging, resolving, or
    reopening an item notifies the original author (walking the carry-forward
    chain back to the first copy) unless they acted on their own item; each
    new handoff notifies the original author of every carried item once. The
    header bell shows a server-rendered unread count refreshed via
    `router.refresh()`; opening the inbox marks the caller's notifications read
    (plus an explicit **Mark all read** button). Rows link to the handoff and
    show the actor, item title, and handoff number.
11. **Workspace settings** (`/app/[slug]/settings`) shows workspace details to
    every member. Owners can rename the workspace (slug unchanged, logged as
    `workspace.renamed`, reflected in the sidebar and page titles) and rotate
    or revoke pending invite links (old links stop working immediately; a
    rotated link is shown once). Role changes and member removal guard against
    demoting or removing the last owner.
12. **Account** (`/account`) lets any signed-in user change their display name,
    change their password (current password checked by Better Auth, other
    sessions signed out, this one kept), or sign out of all sessions. Another
    user's session is never affected.
13. **Sign out / sign in** (`/sign-in`) returns users to their first workspace or
    their validated `next` destination.

## Project structure

```
drizzle/                 SQL migrations
scripts/migrate.ts       migration runner (PGlite or Neon)
docs/                    product spec, architecture, backlog
src/app/                 routes: landing, (auth), onboarding, invite/[token], app/[slug], account, actions, api/auth
src/components/          brand, ui, auth, onboarding, team, handoffs, activity, notifications, settings, account, app shell + nav, marketing
src/db/                  lazy database singleton + Drizzle schema
src/lib/                 auth, session, validation, next-path, slug, activity, activity-format, notification-format, form state, utils
src/server/              workspace, invite, handoff, handoff-item, notification, and activity services, tenant gate, request origin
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
