# Relay — case study

**The shift ends. Nothing gets lost.**

Relay is a shift-handoff log for small teams — cafés, labs, support desks,
studios — that run in shifts. It replaces the whiteboard photo and the "did
anyone tell the next crew about the fridge?" group chat with one shared,
accountable handoff.

- **Live:** https://relay-chi-neon.vercel.app
- **Demo workspace:** `/app/bluebird-cafe-downtown`
  - Owner: `maya@bluebird.demo` / `relay-demo-2026`
  - Member: `sam@bluebird.demo` / `relay-demo-2026`
  - Demo-only accounts. The live workspace is shared — treat it as a sandbox.
- **Stack:** Next.js 16 (App Router, React 19, Server Actions), TypeScript
  strict, Tailwind CSS v4, Better Auth, Drizzle ORM, Postgres (PGlite locally,
  Neon in production), Zod, Vitest, Playwright + axe.
- **Code:** https://github.com/MedAzizGhanmi7/relay

## The problem

At the end of a shift, the outgoing crew knows things the incoming crew does
not: a fridge is running warm, a delivery arrived short, a blender blade is
cracked. Those notes usually live in a group chat, a paper log, or someone's
memory. The next shift has no way to tell what was **seen**, what was
**actually handled**, and what quietly fell through.

Relay narrows the product to three moments:

1. **Write the handoff.** A workspace has at most one active handoff. Items
   carry priority, an optional owner, and an optional due time.
2. **Get a receipt.** The incoming shift acknowledges an item (seen, not done)
   and later resolves it. Each transition records who did it and when.
3. **Carry it forward.** Writing the next handoff completes the current one
   and automatically copies every unresolved item (`open` or `acknowledged`)
   into the new one, linked back to where it came from. Resolved items stay
   behind as history.

Everything else — invites, the append-only activity feed, in-app
notifications, workspace settings, account management — exists to make those
three moments usable by a real team.

## Constraints

- **Solo build, seven vertical slices.** Each day had to end deployable and
  demoable, not with a half-wired layer waiting for a later day.
- **Free tiers only, no custom domain.** The app lives on a Vercel subdomain
  and a Neon Postgres branch; auth had to work on both production and preview
  URLs without a fixed domain.
- **No email delivery.** With no domain and no mail provider, invitations
  cannot depend on email. They are copy-paste single-use links, and all
  notifications are in-app.
- **No secrets in the repo or the client.** Accounts stay user-owned. The
  repository can be cloned and run without cloud credentials.
- **No invented data.** Every number in this document comes from the
  repository, its test output, or the database schema.

## Architecture

```
Browser — React 19 Server + Client Components
  │  Server Actions, route handlers, Next.js App Router
  ▼
src/server/* — typed services: workspaces, invites, handoffs, items,
               notifications, activity, rate limiting, demo seed
  │  every mutation is one Postgres transaction
  ▼
src/db/schema — Drizzle schema: 13 tables, 4 SQL migrations
  │  PGlite locally (.data/relay)  /  Neon serverless pool in production
  ▼
Postgres — source of truth for data, sessions, rate-limit counters, activity
```

| Layer | Choice | Why |
| --- | --- | --- |
| App | Next.js 16 App Router + Server Actions | Server-rendered pages with mutations next to the data; no separate API layer to keep in sync for this size of app. |
| Auth | Better Auth + Drizzle adapter | Email/password sessions, cookie handling with `nextCookies`, a built-in database-backed HTTP limiter. |
| Data | Drizzle ORM + Postgres | Explicit SQL migrations and constraints, typed queries, and the same engine locally and in production. |
| Local DB | PGlite | Real Postgres semantics in-process: `npm install && npm run db:migrate && npm run dev` needs no database server. |
| Validation | Zod 4 | Shared schemas for forms and server actions; field-level errors, never raw DB errors. |
| Tests | Vitest + PGlite, Playwright, axe | Service logic is tested against migrated Postgres; user journeys and accessibility are tested in a real browser. |

### The decisions that matter

**One active handoff per workspace, enforced by the database.** A partial
unique index (`handoff_one_active_per_workspace` on `workspace_id WHERE status
= 'active'`) makes two active handoffs impossible even if two requests race.
The creating transaction also locks the current active row `FOR UPDATE`, so
the normal path becomes an orderly "complete old, create new" and a losing
concurrent request gets a friendly conflict message instead of a stack trace.

**Carry-forward is one transaction, not a background job.** Completing the old
handoff, marking its unresolved items `carried_forward`, inserting linked
copies in the new handoff, notifying the original authors, and writing the
activity rows all commit together. If any step fails, nothing moves and no
item is silently dropped. The new copies point back through
`carried_from_item_id`; the old copies get a forward link from the new row.

**Item transitions re-check everything inside row locks.** Acknowledge,
resolve, reopen, and mid-shift add are validated in the server action, then
re-validated in the service inside a transaction that locks the handoff and
the item, checks membership, and updates with a status guard. Invalid
transitions, completed handoffs, non-members, and item IDs from another
workspace write nothing. Reopen clears both receipts so a reopened item is
cleanly `open`; the earlier history remains in the append-only activity log.

**Invites are hashed, single-use links.** Creating an invite stores only the
SHA-256 hash of a 32-byte random token. The raw token is shown once on the Team
page. Links expire after seven days and are accepted in one transaction that
checks validity, expiry, reuse, and existing membership before inserting the
membership with the invitation's own role.

**Activity metadata is presentation input, not markup.** The activity log is
append-only. Each action type has a formatter that reads known metadata keys
through type guards and resolves handoff links only inside the current
workspace. Missing fields, former members, deleted handoffs, and unknown
actions degrade to a neutral sentence instead of leaking raw JSON.

**Notifications are written with the action that causes them.** Acknowledging,
resolving, or reopening an item notifies the original author — walking the
carry-forward chain back to the first copy — unless they acted on their own
item. Creating a handoff notifies the original author of each carried item
once. Unread counts are server-rendered and refreshed with `router.refresh()`.

**Rate limits live in Postgres, because serverless instances do not share
memory.** Better Auth's built-in HTTP limits (100 requests / 10 seconds
globally; 3 requests / 10 seconds for sign-in, sign-up, change-password, and
change-email) use its `rate_limit` table in production. Invite acceptance is a
server action outside that HTTP limiter, so it uses an app-level fixed-window
limiter (`action_rate_limit`) capped at 10 attempts per 10 minutes per client.
A single `INSERT … ON CONFLICT DO UPDATE … RETURNING` makes check-and-increment
atomic across concurrent invocations. Keys are SHA-256 hashes of the client
IP; raw IPs are never stored. If the counter store fails, invite acceptance
fails open rather than blocking legitimate teammates.

**Postgres everywhere means fewer surprises.** PGlite runs the same committed
SQL migrations and tests as Neon. Production only swaps the driver
(`@neondatabase/serverless` Pool + `drizzle-orm/neon-serverless`). That is why
the integration tests can cover locks, partial unique indexes, transaction
rollbacks, and the carry-forward chain without mocks.

## What shipped, day by day

| Day | Commit | Shipped |
| --- | --- | --- |
| 1 | `a8b3a8e` | Landing page, Better Auth email/password, onboarding, workspace creation in one transaction, workspace tenant gate, base Drizzle schema, CI, first deploy. |
| 1 fix | `43f7751` | Auth base URL derives `https://$VERCEL_URL` when `BETTER_AUTH_URL` is unset, so preview and production work before a custom domain exists. |
| 2 | `555eaa7` | Single-use, hash-only invite links; Team page; role selection; invite landing with sign-in/sign-up round trip; owner-only invite management. |
| 3 | `4648b70` | Handoff creation with 1–50 items, validation, priority/owner/due; supersession and carry-forward in one transaction; one-active-handoff partial unique index; handoffs index and detail. |
| 4 | `a79b271` | Item lifecycle: acknowledge, resolve, reopen; receipts with actor and time; carried-from links; mid-shift add-item; read-only completed handoffs; status counters. |
| 5 | `d42da10` | Append-only activity feed with defensive formatting, pagination, links, relative and absolute timestamps; live overview with active handoff, setup progress, recent activity. |
| 6 | `28d4ea6` | In-app notifications and unread bell; workspace settings (rename, rotate/revoke pending invites, last-owner guard); account page (display name, password change, sign out of all sessions). |
| 7 | this slice | Hardening, deterministic demo seed, real screenshots and walkthrough, case study. Details below. |

### Day 7: hardening, launch, and the demo

- **Rate limiting:** Better Auth database-backed limits in production; an
  atomic Postgres fixed-window limiter for invite acceptance; E2E runs disable
  the auth limiter through `RELAY_E2E=1` (never set in deployments).
- **Error handling:** every server action maps Zod failures to field errors
  and catches unexpected service/database failures, returning a friendly
  message or logging and continuing. Raw database errors do not reach the UI.
- **Resilience UI:** route-level `loading.tsx` skeletons for account and new
  handoff, `error.tsx` boundaries at root and workspace level with `retry()`,
  `global-error.tsx`, and friendly root plus workspace-scoped `not-found.tsx`.
- **Metadata:** per-page titles and descriptions, noindex on private routes,
  Open Graph/Twitter metadata, and a generated 1200×630
  `opengraph-image.tsx` with no external fetches.
- **Accessibility:** contrast tokens adjusted, skip link and focus styles
  verified, account-menu accessible names fixed, count cards use valid
  description-list markup, and `prefers-reduced-motion` disables entrance
  animations.
- **Demo seed:** `src/server/demo-seed.ts` + `scripts/seed-demo.ts` build a
  deterministic workspace (2 accounts, 2 handoffs showing carry-forward, 6
  items across open/acknowledged/resolved/carried-forward, 13 activity rows,
  3 unread notifications). Re-running resets the same data. The CLI refuses to
  touch a configured `DATABASE_URL` unless `ALLOW_SEED=1`.
- **Demo assets:** four real screenshots from the seeded demo workspace in
  `docs/screenshots/`, and a 64-second recorded walkthrough in
  `docs/demo/relay-walkthrough.webm` covering sign-up, invite, handoff,
  acknowledge/resolve, notifications, and carry-forward.
- **Documentation:** README rewritten around the live demo, credentials,
  architecture, scripts, hardening, and deployment; this case study added.

## What broke, and how it was fixed

These are real failures encountered while building and running the project.

| Failure | Cause | Fix |
| --- | --- | --- |
| Auth callbacks and cookies pointed at `localhost` on the deployed site. | `BETTER_AUTH_URL` was unset on Vercel and the auth config fell back to `http://localhost:3000`. | `getBaseUrl()` now uses explicit `BETTER_AUTH_URL`, then `https://$VERCEL_URL`, then localhost. Commit `43f7751`. |
| The E2E job in GitHub Actions failed during `next build`. | The build evaluates auth configuration and the E2E job had no build-time auth environment. | The CI E2E job now supplies throwaway auth env values; neither contains a real secret. Commit `65387bc`. |
| The copy-invite-link E2E test failed in headless Chromium. | Headless Chromium denies clipboard writes without an explicit permission grant. | The test grants `clipboard-read`/`clipboard-write` on the page context before clicking Copy. Commit `b89c7c9`. |
| Unknown handoff IDs rendered the not-found UI but returned HTTP 200. | A `loading.tsx` boundary high in the route streamed the shell before the page discovered the missing handoff; Next.js cannot change the status after streaming starts. | Removed the catch-all loading boundaries around routes that call `notFound()`, keeping skeletons on account and new-handoff routes. Unknown IDs now return a real 404 with the workspace-scoped not-found UI. |
| The demo seed's second handoff listed items in the reverse of the intended order. | `minutesBefore` subtracted an extra seconds offset, so `t(540, 2)` was earlier than `t(540, 1)` and sorted first. | The helper now treats the seconds argument as an offset added to the base time; the seed test asserts the exact order and the demo seed's timestamps are strictly ordered. |
| Axe reported color-contrast violations on content that looked readable in a static view. | Entrance animations fade text in from low opacity, and axe scanned mid-animation. | Actual contrast token fixes were applied (muted ink, signal-orange backgrounds, dark-section text), and the accessibility spec runs with reduced motion emulated — which also exercises the `prefers-reduced-motion` path. |
| The demo-credentials test asserted the wrong session cookie name. | Better Auth prefixes cookies with `better-auth.` by default, not the app name. | Test now asserts `better-auth.session_token` and validates successful sign-in for both seeded accounts. |

## Verification

All of the following were run locally on the final tree before deploying:

| Check | Result |
| --- | --- |
| `npm run lint` | clean |
| `npm run typecheck` | clean |
| `npm test` | 14 test files, 117 tests passed (unit + integration against migrated PGlite) |
| `npm run build` | production build clean |
| Playwright (`PLAYWRIGHT_CHANNEL=chrome npx playwright test`) | 21 tests passed against a fresh `.data/e2e`: 16 user-journey tests + 5 accessibility tests |
| Accessibility | axe scans with WCAG 2.0/2.1/2.2 A + AA tags over landing, sign-in, sign-up, not-found, onboarding, overview, handoffs, new handoff, handoff detail, activity, notifications, team, settings, account, and both 404 states; zero violations |
| Database | 4 migrations (`0000`–`0003`), 13 tables |
| Production | Vercel production deployment with Neon; migration `0003` applied; end-to-end flow rechecked live |

The test suite is the evidence for the invariants described above: the
partial unique index backstop, A → B → C carry-forward chains, the full item
transition matrix, cross-workspace ID rejection, invite expiry/reuse, activity
formatting fallbacks, rate-limit windows and persistence, Better Auth limiter
behavior, and seeded demo sign-in. CI runs `verify` (lint, typecheck, test,
build) and `e2e` on pushes and pull requests.

## Tradeoffs and what I would do next

- **No email delivery is a deliberate scope cut, not an oversight.** It keeps
  the product usable with zero vendors and no custom domain. Adding a provider
  later would not need a schema change: the Better Auth verification table is
  already present, and invite emails could reuse the existing hashed invite
  row. Until then, invites are copy-paste links and notifications are in-app.
- **Polling/refresh over realtime.** Unread counts refresh after actions via
  `router.refresh()`; a second user's changes appear on their next navigation
  or refresh. Realtime would be nice, but it is not needed to prove the core
  handoff loop and would add a service dependency.
- **One active handoff per workspace.** This is the product's simplifying
  constraint. Multiple concurrent shifts or departments would need a scope
  (team/location) above handoffs; the partial unique index would become
  `(workspace_id, scope) WHERE status = 'active'`.
- **Small-team roles.** Owner and member cover the current product. Finer
  permissions (for example, limiting who can resolve items) would be a
  straightforward extension of the membership role checks, but would add
  complexity without a concrete user need yet.
- **Operational visibility.** Rate-limit rows are visible in Postgres
  (`rate_limit`, `action_rate_limit`) but there is no dashboard or alerting.
  For a production team I would add structured logs and a simple metrics view
  before tuning limits.

## Try it in five minutes

1. Open https://relay-chi-neon.vercel.app and scan the landing page.
2. Sign in as `maya@bluebird.demo` (password `relay-demo-2026`) and open the
   "Morning → Evening" handoff. The open blender item is marked as carried
   from handoff #1; handoff #1 is completed and read-only with its resolved
   item left behind.
3. Open **Activity** to read the same story as an append-only list of events.
4. Sign in as `sam@bluebird.demo` to see the member view: no owner-only invite
   form, the same workspace, the receipts Sam left.
5. To run it yourself, use the quick start in the [README](../README.md):
   `npm install`, `npm run db:migrate`, `npm run db:seed:demo`, `npm run dev`.
   The [64-second walkthrough](../docs/demo/relay-walkthrough.webm) shows the
   full loop from an empty database: sign up, invite, handoff, receipts, and
   carry-forward.
