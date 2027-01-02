# Relay — Architecture

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 16.5 (App Router, React 19, Turbopack) | Server Components + Server Actions keep the Day 1 surface small; one deployable. |
| Language | TypeScript strict | `tsc --noEmit` runs in CI. |
| Styling | Tailwind CSS v4 (`@theme inline` tokens) | Design tokens in `globals.css`; no config file needed. |
| Auth | Better Auth 1.7 (`emailAndPassword`, `nextCookies`, Drizzle adapter) | Owns users, sessions, password hashing, and cookies. |
| ORM | Drizzle ORM 0.45 (`pg-core`) | Typed SQL, explicit transactions, SQL-first migrations. |
| Validation | Zod 4 | Shared between server actions and tests. |
| Local DB | PGlite (`@electric-sql/pglite`, persisted in `.data/relay`) | Real Postgres engine, zero install, matches production SQL. |
| Production DB | Neon serverless Postgres (`@neondatabase/serverless` Pool + `drizzle-orm/neon-serverless`) | Works on Vercel serverless; supports interactive transactions (`neon-http` does not). |
| Tests | Vitest 5 (unit + PGlite integration), Playwright + axe | Fast service-level tests against real Postgres semantics, plus real-browser journeys and accessibility scans. |

> Note on `node_modules/next/dist/docs`: this project pinned Next 16.5.3. Cache
> Components / `partialPrefetching` are disabled in `next.config.ts` so cookie
> reads work without extra Suspense boundaries. Next 16 uses `proxy.ts` rather
> than `middleware.ts` — Relay does not need either yet; authorization lives in
> the server layout/actions.

## Directory map

```
relay/
├─ drizzle/                     generated SQL migrations (+ meta)
├─ docs/                        product spec, architecture, backlog
├─ scripts/migrate.ts           applies migrations to PGlite or DATABASE_URL
├─ src/
│  ├─ app/
│  │  ├─ (auth)/                sign-in / sign-up pages + split-screen layout
│  │  ├─ actions/               "use server" auth, workspace, invite, handoff, and item actions
│  │  ├─ api/auth/[...all]/     Better Auth route handler
│  │  ├─ app/[slug]/            authenticated workspace area
│  │  │  ├─ page.tsx            overview (live handoff, checklist, recent activity)
│  │  │  ├─ activity/           paginated workspace activity feed
│  │  │  ├─ team/               members + invite links
│  │  │  └─ handoffs/           index, new, [id] detail
│  │  ├─ onboarding/            first-run workspace creation
│  │  ├─ layout.tsx, page.tsx   fonts, metadata, marketing landing page
│  ├─ components/               brand, ui, auth, onboarding, team, handoffs, activity, app shell, marketing
│  ├─ db/
│  │  ├─ index.ts               lazy DB singleton (PGlite or Neon Pool)
│  │  └─ schema/                auth.ts (Better Auth), relay.ts (domain)
│  ├─ lib/                      auth config, session helpers, validation, slug,
│  │                            activity action names, activity formatter, form state, utils
│  └─ server/                   workspaces.ts, invites.ts, handoffs.ts, handoff-items.ts,
│                               activity.ts (domain services), workspace-context.ts (tenant gate)
├─ .github/workflows/ci.yml     lint → typecheck → test → build
└─ vitest.config.mts, playwright.config.ts
```

## Request flow

### Authentication

- `src/lib/auth.ts` constructs Better Auth lazily (`getAuth()`), backed by the
  same Drizzle schema as the rest of the app: `user`, `session`, `account`,
  `verification`.
- `/api/auth/[...all]` exposes Better Auth's handler via `toNextJsHandler`.
- Server actions call `auth.api.signUpEmail` / `signInEmail` / `signOut` with
  `headers()` and the `nextCookies()` plugin (last in the plugin list) writes
  the `Set-Cookie` header through Next's cookie store.
- `src/lib/session.ts`:
  - `readSession()` — uncached, for server actions.
  - `getCurrentSession = cache(readSession)` — deduped per request for RSC.
  - `requireUser()` — redirects to `/sign-in` if anonymous.
  - `requireActionSession()` — same for actions.

### Authorization and tenancy

`getWorkspaceContext(slug)` in `src/server/workspace-context.ts` is the single
gate for `/app/[slug]/layout.tsx` and pages beneath it:

1. `requireUser()` ensures a valid session.
2. `getWorkspaceAccess(userId, slug)` joins `workspace` with `membership` on
   both `workspaceId` and `userId`.
3. No row → `notFound()` (404) for both "workspace missing" and "not a member".

Every future mutation must take `userId` from the session and re-check
membership in its service function. UI hiding is never the control.

All domain tables carry `workspace_id` with FK cascade, and queries always
filter by the workspace resolved from membership.

### Server actions

- `src/app/actions/auth.ts` — sign up, sign in, sign out.
- `src/app/actions/workspace.ts` — create workspace.
- `src/app/actions/invites.ts` — create invite (owner-only, returns the link
  once for the copy panel) and accept invite.
- `src/app/actions/handoffs.ts` — create handoff. The client form serializes
  its repeatable item rows as JSON in a hidden `items` field; the action parses
  it, validates with `createHandoffSchema`, maps nested errors through
  `collectPathFieldErrors` (`items.<i>.<field>`), re-checks workspace
  membership, calls the service, revalidates the overview + handoffs index,
  and redirects to the new detail page outside the `try`.

`/sign-in` and `/sign-up` call `redirectIfSignedIn()` (`src/server/redirects.ts`)
so an authenticated visitor goes straight to a validated relative `next`
destination (e.g. `/invite/<token>`), their first workspace, or `/onboarding`.
The same `sanitizeNextPath()` (`src/lib/next-path.ts`) is re-applied to the
hidden `next` field inside `signInAction` / `signUpAction`, so an off-site URL
can never become an open redirect. Password inputs are controlled by React state so a failed
validation round-trip keeps what the user typed instead of clearing the fields
(React 19 resets uncontrolled form inputs after an action completes).

Actions return a typed `{ status, message?, fieldErrors?, values? }` state for
`useActionState` (field errors from `collectFieldErrors`) and `redirect()` on
success. Expected auth failures (bad credentials, duplicate email, rate limit)
are mapped from `APIError` to friendly messages; unexpected errors are logged
and produce a generic message.
- `src/app/actions/handoff-items.ts` — item transitions and add-item.
  `transitionItemAction` accepts `acknowledge | resolve | reopen`, checks that
  the item belongs to the handoff named in the URL inside the caller's
  workspace (so an item id from another handoff or tenant is rejected before
  any mutation), then calls the service. `addItemAction` validates the single
  item with `handoffItemInputSchema`, maps `ownerId` errors back to the field,
  and rejects non-active handoffs. Both revalidate the workspace overview,
  handoffs index, and detail page on success and on expected domain errors so a
  stale page snaps back to the true state beside the message.

### Workspace creation transaction

`createWorkspaceForUser(userId, name)` (`src/server/workspaces.ts`):

```
BEGIN
  INSERT workspace (name, slug = slugify(name)-random6, createdById)
  INSERT membership (workspaceId, userId, role = owner)
  INSERT activity_log (workspaceId, actorId, action = workspace.created, metadata)
COMMIT
```

An integration test proves the rollback: a failing membership insert leaves no
orphan workspace row.

### Invite flow (`src/server/invites.ts`)

- `createInvite(userId, workspaceId, { role })` re-checks that the caller has an
  `owner` membership (UI hiding is not the control), generates a 32-byte random
  token (`base64url`, 43 chars), stores only its SHA-256 hash with a 7-day
  expiry, and logs `member.invited` in the same transaction. The raw token is
  returned once to the caller for the copyable `/invite/<token>` URL.
- `getInviteByToken(token)` hashes the token and joins workspace + inviter for
  the landing page. It returns a `pending | accepted | expired` status; unknown
  tokens return `null` (404).
- `acceptInvite(userId, token)` runs in one transaction:

```
BEGIN
  SELECT invitation ... WHERE token_hash = sha256(token) FOR UPDATE
  -- reject: missing (invalid), accepted_at set (accepted), expires_at <= now (expired)
  SELECT workspace ...
  SELECT membership ... -- reject already_member with the workspace slug
  INSERT membership (role = invitation.role)   -- never a caller-supplied role
  UPDATE invitation SET accepted_at = now(), accepted_by_id = userId
    WHERE accepted_at IS NULL                    -- second line of defence
  INSERT activity_log (action = member.joined, metadata = { invitationId, role })
COMMIT
```

The row lock serializes concurrent accepts of the same token. Because the role
always comes from the invitation row, ownership in workspace A never carries
into workspace B.

### Handoff supersession + carry-forward (`src/server/handoffs.ts`)

`createHandoff(userId, workspaceId, { title, summary?, items[] })` runs in one
interactive transaction (Neon Pool or PGlite — both support `FOR UPDATE`):

```
BEGIN
  SELECT membership ...                       -- reject non-members (not_member)
  SELECT user ids FROM membership ...         -- every ownerId must belong to
                                              -- this workspace (invalid_owner)
  SELECT active handoff ... FOR UPDATE        -- serializes concurrent creates
  SELECT outgoing open/acknowledged items
    ORDER BY created_at, id
  SELECT coalesce(max(sequence), 0) + 1       -- sequence per workspace
  UPDATE outgoing handoff SET status = 'completed',
    completed_by_id, completed_at             -- must happen BEFORE the insert:
                                              -- the partial unique index allows
                                              -- only one active row at any instant
  INSERT handoff (active, shift_label = title, summary)
  FOR each outgoing unresolved item:
    UPDATE item SET status = 'carried_forward'  -- guarded by status IN (...)
    INSERT new item (open, carried_from_item_id = old id,
      same title/details/priority/owner/due; ack/resolve fields cleared)
    INSERT activity_log (item.carried_forward, metadata = from/to ids)
  INSERT activity_log (handoff.completed, metadata = supersededBy, carriedCount)
  INSERT activity_log (handoff.created, metadata = sequence, itemCount,
    carriedItemCount, supersededHandoffId)
COMMIT
```

- `resolved` items are never touched; the old `open`/`acknowledged` rows stay
  as `carried_forward` so the completed handoff is an honest record of what was
  passed on. The new copies are fresh `open` items, so acknowledgement never
  transfers across shifts.
- The partial unique index `handoff_one_active_per_workspace` is the backstop.
  Unique violations (`23505`, found by walking Drizzle's error `cause` chain)
  are mapped to `HandoffError("conflict", "Another handoff was just created…")`;
  other database failures propagate unchanged.
- Carried copies get explicit `created_at` timestamps (`base − 1000 + index`)
  ahead of newly authored items (`base + index`) so display order is carried
  items in their original order, then new items in form order.
- Read helpers: `getActiveHandoff`, `listHandoffs` (active first, then
  `sequence` desc; counts via one grouped `count(*)` query), and
  `getHandoffDetail(workspaceId, id)` (UUID-regex guard, workspace-scoped,
  returns `null` for malformed/unknown ids so the page can `notFound()`). The
  detail query also joins the acknowledger/resolver users for receipt names and
  self-joins `handoff_item` → `handoff` through `carried_from_item_id` to expose
  `carriedFrom: { handoffId, sequence, title }` for the origin link, plus the
  reverse self-join on the unique `carried_from_item_id` index to expose
  `carriedTo: { handoffId, sequence, title }` so a completed handoff's item links
  forward to the copy that continued it. Following those links walks an item's
  chain across any number of supersessions.

### Item state machine (`src/server/handoff-items.ts`)

```
open ──acknowledge──▶ acknowledged ──resolve──▶ resolved
  │                                                │
  └────────────────resolve────────────────▶ resolved
                                                   │
                              reopen ◀─────────────┘   (back to open)
```

- `acknowledgeItem(userId, itemId)`: only `open → acknowledged`; sets
  `acknowledged_by_id` / `acknowledged_at`; logs `item.acknowledged`.
  Acknowledging an already acknowledged item returns
  `HandoffItemError("invalid_transition", "This item is already acknowledged.")`
  and writes nothing.
- `resolveItem(userId, itemId)`: `open | acknowledged → resolved`; sets
  `resolved_by_id` / `resolved_at` (preserving any acknowledgement receipt);
  logs `item.resolved`.
- `reopenItem(userId, itemId)`: only `resolved → open`; clears both receipt
  pairs so the item is a clean open item again; logs `item.reopened` (the
  append-only activity log keeps history).
- `addItem(userId, handoffId, input)`: validates with the shared
  `handoffItemInputSchema`; only the workspace's **active** handoff accepts new
  items; the owner must be a member of that workspace (or omitted); new items
  are `open`, created by the caller, ordered after existing items with explicit
  `created_at` offsets, and log `item.created`.
- Every transition runs in one transaction in a fixed lock order — handoff
  `FOR UPDATE`, then item `FOR UPDATE` — the same order `createHandoff` and
  `addItem` use, so a transition can never race a supersession into a
  half-carried item. The `UPDATE` repeats the allowed-status predicate as a
  second line of defence. A completed handoff rejects all item changes with
  `handoff_not_active`; non-members get `not_member`; malformed or missing ids
  get `not_found`. Errors roll back, leaving the item and activity log
  untouched.
- Detail UI (`src/app/app/[slug]/handoffs/[id]/page.tsx`,
  `src/components/handoffs/item-actions.tsx`, `add-item-form.tsx`) groups items
  by status, renders receipts plus carried-from and carried-into links, and
  offers only the actions valid for each state via server actions with pending
  and inline error states. Completed handoffs render no action buttons and no
  add-item form.

### Activity feed (`src/server/activity.ts`, `src/lib/activity-format.ts`)

- `listActivity(workspaceId, { page, pageSize })` returns one newest-first page
  of `activity_log` (`order by created_at desc, id desc`; default 20 per page,
  clamped to 1–50), a total count, and `page` / `totalPages`. Page numbers are
  normalized (nonsense → 1, past the end → last page) so `?page=` can never
  crash the page.
- Every row is filtered by `workspace_id`; the actor name comes from a
  left join (deleted actors render as a former teammate). The service also
  collects every handoff id referenced by the page's rows — `handoff_id` and
  metadata keys `handoffId`, `fromHandoffId`, `toHandoffId`,
  `supersededByHandoffId`, `supersededHandoffId` — and resolves them in one
  workspace-scoped query, so a foreign id can never link into another tenant's
  handoff.
- `describeActivity(input, { slug, handoffs })` is a pure presenter that turns
  each action type into text/entity/link parts plus an icon key and tone. It
  reads metadata defensively (string/number/role guards), never emits raw
  metadata or JSON, falls back to metadata labels without a link when a handoff
  row is gone, and renders an unknown action as a neutral “updated the
  workspace.” sentence.
- `/app/[slug]/activity` (members only via the workspace layout gate) renders
  the feed with actor initials, relative + absolute UTC timestamps, and
  previous/next links while `totalPages > 1`. The overview fetches the same
  service with `pageSize: 5` for its Recent activity card.

### Database access

`src/db/index.ts` exposes a lazy `getDb()` singleton:

- If `DATABASE_URL` is set → `new Pool({ connectionString, max: 5 })` with
  `drizzle-orm/neon-serverless`.
- Otherwise → `PGlite` at `PGLITE_DATA_DIR ?? .data/relay` with
  `drizzle-orm/pglite`.
- Both are typed through `Database = PgDatabase<PgQueryResultHKT, typeof schema>`
  so services such as `createWorkspaceForUser(userId, name, db = getDb())` are
  driver-agnostic and injectable in tests.
- `serverExternalPackages: ["@electric-sql/pglite"]` keeps PGlite out of the
  bundle. The `.data/` mkdir call uses a `turbopackIgnore` hint so build output
  tracing stays scoped.

### Schema highlights (`src/db/schema/relay.ts`)

- `workspace.slug` unique; `membership (workspace_id, user_id)` unique;
  `membership.user_id` indexed.
- `invitation.token_hash` unique — raw tokens are never stored. `email` is
  nullable: Relay has no email delivery yet, so invite links are copy-paste and
  not tied to an address. `accepted_at` / `accepted_by_id` mark single use.
- `handoff`: partial unique index `handoff_one_active_per_workspace` on
  `(workspace_id) WHERE status = 'active'` — the "one current handoff" rule is
  enforced by the database, not only by code.
- `handoff_item`: unique index on `carried_from_item_id` (nullable — Postgres
  allows many NULLs), indexes for `(handoff_id, status)` and
  `(workspace_id, status)`, plus `acknowledged_by`/`resolved_by` FKs to `user`.
- `activity_log`: `workspace_id` indexed, `actor_id` FK, JSONB `metadata`,
  append-only by convention (no update/delete service methods).

## Environment and deployment

| Variable | Local | Production (Vercel + Neon) |
| --- | --- | --- |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Optional at first: when unset, `getBaseUrl()` derives `https://$VERCEL_URL`, so preview and production deployments work before a custom domain exists. Set explicitly once a custom domain is attached. |
| `BETTER_AUTH_SECRET` | random 32-byte hex in `.env.local` | Vercel secret, different value |
| `DATABASE_URL` | empty → PGlite | Neon pooled connection string (`sslmode=require`) |
| `PGLITE_DATA_DIR` | optional, defaults `.data/relay` | unused |

- `scripts/migrate.ts` loads `.env.local` then `.env`, and runs Drizzle's
  migrator against PGlite or the Neon pool. `npm run db:migrate` is the single
  command in both environments; in CI/Vercel run it before/with deploys, or use
  `drizzle-kit migrate` in a release step.
- Migrations are generated SQL committed under `drizzle/` (`db:generate`).
- On Vercel, `DATABASE_URL` switches the runtime to Neon automatically; the
  PGlite branch is never taken. Running migrations against Neon requires the
  WebSocket transport that `@neondatabase/serverless` Pool provides via Node 24's
  global `WebSocket`.
- Known tradeoff: the Neon pool is cached on `globalThis` per server instance;
  serverless instances each hold up to 5 connections. Acceptable for early
  access; revisit with a smaller pool or HTTP driver for read-only queries if
  connection limits become a problem.

## Testing strategy

- **Unit (Vitest):** Zod schemas (email normalization, password policy,
  confirm mismatch, workspace name rules, invite role, handoff title/items/
  priority/due-date and nested error paths), slug generation,
  `sanitizeNextPath` / `authHref` open-redirect guards, `formatRelativeTime`,
  and the activity formatter (every action type, singular/plural counts,
  missing metadata, missing actor, foreign/missing handoff refs, unknown
  actions never leaking metadata).
- **Integration (Vitest + in-memory PGlite):** runs real migrations from
  `drizzle/`, then exercises workspace creation (membership + activity +
  rollback), listing order, member counts, and the 404-equivalent access gate;
  invites cover owner-only creation, hash-only storage (raw token absent from
  rows and metadata), 7-day expiry, accept success, reuse, expiry,
  already-member, unknown token, role isolation across workspaces, member and
  pending-invite listings; handoffs cover first-handoff creation and trimming,
  non-member + cross-workspace owner rejection with no partial writes,
  supersession carrying `open` + `acknowledged` items forward while leaving
  `resolved` behind (with activity records and the carried-from chain),
  no-carry when every item is resolved, A → B → C chaining, the partial unique
  index backstop + mapped conflict error, and query helpers (active-first list
  order, grouped counts, tenant scoping, malformed/unknown ids); item lifecycle
  tests cover the full transition matrix (every status × action, receipts,
  cleared fields, activity metadata), invalid transitions and completed
  handoffs writing nothing, non-member/cross-workspace/malformed/unknown ids,
  add-item owner validation and active-only rule, ordering, detail receipts
  plus carried-from origin links and forward carried-into links across an
  A → B → C chain; activity tests cover newest-first ordering, pagination and
  page/pageSize clamping, empty workspaces, actor names, tenant isolation
  (including foreign handoff references in metadata), and real mutation events
  resolving their handoffs.
- **E2E activity + history:** `e2e/activity.spec.ts` runs a two-user journey
  (owner invites, teammate joins, acknowledges, adds, resolves, reopens; owner
  supersedes) asserting every mutation appears in the feed with the right actor,
  sentence, handoff/team link, and relative + absolute timestamps with no raw
  JSON, plus the overview's five most recent events and “View all” link; a
  second test walks three handoffs in index order and follows a repeatedly
  carried item's chain #1 → #2 → #3 and back through the links.
- **E2E item lifecycle:** `e2e/handoff-items.spec.ts` walks
  acknowledge → resolve → reopen → resolve-from-open with receipts, counters,
  and per-state buttons (invalid actions absent at every step), checks the
  overview counters, adds an item mid-shift with inline validation, and
  verifies carried-from links and read-only completed handoffs.
- **E2E (Playwright):** smoke covers sign-up → onboarding → create workspace →
  dashboard → sign out → sign in → wrong password → signed-in redirects, plus
  non-member workspace 404 and duplicate email; invites cover a two-user
  journey (owner creates link → invitee signs up via `?next=` → accepts →
  becomes a member; reuse and already-member states; non-owner has no invite
  form; off-site `next` ignored; mobile Team, Handoffs, Activity, and Settings
  links with active states);
  handoffs cover validation, creating a two-item handoff (priority, owner,
  due), detail counts, the overview active card replacing the empty state and
  advancing setup progress, a second handoff superseding the first with
  carried items and index/detail state, and 404 for unknown/malformed ids.
  `notifications.spec.ts` covers two-user notifications, carry-forward
  notifications, self-actions staying silent, and read-state clearing;
  `settings-account.spec.ts` covers rename, invite rotation/revocation,
  read-only member settings, display name, password change, and sign-out;
  `accessibility.spec.ts` runs axe (WCAG 2.0/2.1/2.2 A + AA) across public,
  signed-in, and 404 pages plus keyboard skip-link and focus-ring checks.
  Runs a production build on port 3100 with an isolated `PGLITE_DATA_DIR`
  (`.data/e2e`) and `RELAY_E2E=1` (disables Better Auth's 3-per-10s limit for
  the test run only). `PLAYWRIGHT_CHANNEL=chrome` reuses an installed browser
  instead of Playwright's downloaded Chromium.
- **Day 7 hardening tests:** `rate-limit.test.ts` exercises the atomic
  fixed-window limiter against PGlite (allow, cap, retry-after, window reset,
  independent buckets, raw-IP-free keys); `auth-rate-limit.test.ts` verifies
  Better Auth database storage and E2E bypass; `demo-seed.test.ts` verifies
  seed contents/order, determinism, idempotent reset, CLI refusal rules, and
  demo-account sign-in through Better Auth.
- **CI:** GitHub Actions on push/PR runs two jobs: `verify` (`npm ci`, `lint`,
  `typecheck`, `test`, `build`) and `e2e` (installs Chromium, runs the Playwright
  smoke suite). Both use throwaway auth secrets and no `DATABASE_URL`.

## Deliberate tradeoffs

- **No email delivery.** No domain yet; everything is in-app and invite links
  are copy-paste. Better Auth email verification is off. Resend can be added
  later without schema changes (verification table already exists).
- **No route-level middleware.** Server layout + per-action session checks are
  simpler to reason about and impossible to bypass via client navigation.
- **Non-member → 404** instead of 403 to avoid leaking existence of slugs.
- **Overview, Handoffs, Activity, Team, and Settings are all real links** with
  path-based active state; each route's layout and page re-check membership
  server-side rather than relying on the nav.
- **Rate limits live in Postgres, not process memory.** Better Auth's built-in
  limiter uses the `rate_limit` table in production, and invite acceptance
  uses an atomic fixed-window upsert in `action_rate_limit`. Serverless
  instances do not share memory, so an in-memory limiter would be advisory at
  best. The app-level limiter fails open on a counter-store error so a
  transient database problem cannot block legitimate invitees.
- **Activity is page-based, not infinite.** `?page=` keeps the feed shareable
  and server-rendered without client state; 20 rows per page is plenty for a
  small team's shift history, and the index `(workspace_id, created_at)` keeps
  the count and page queries cheap.
- **Activity metadata is presentation input, not markup.** The formatter only
  reads known keys through type guards and links handoffs only after a
  workspace-scoped lookup, so old or malformed rows degrade to a safe sentence
  instead of breaking the feed or exposing raw JSON.
- **Completed handoffs are read-only history.** Supersession carries unresolved
  items forward and leaves resolved ones behind; no item transition or add-item
  call is accepted on a completed handoff, and the detail page hides those
  controls. Reopen is deliberately limited to resolved items of the active
  handoff so history stays immutable.
- **Reopen clears both receipts.** A reopened item returns to a clean `open`
  state; the earlier acknowledgement/resolution remain in the append-only
  activity log rather than lingering on the live item.
- **One form row per item up to 50.** The whole handoff is created in a single
  action so there is no half-written handoff if the browser closes mid-form.
- **Invite tokens are shown once.** Only the SHA-256 hash is stored, so the
  Team page lists pending invites by role and expiry without being able to
  recover the link. A lost link means creating a new invite.
- **PGlite local-first** keeps the repo cloneable and testable without cloud
  credentials; production parity is preserved because both drivers speak
  Postgres SQL through Drizzle.
