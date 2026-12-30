# Relay — Backlog (Days 2–7)

Each day ships a vertical slice that is deployed and demoable. Every task lists
acceptance criteria and the tests that prove it. Anything marked **[needs
accounts]** requires the project owner's GitHub / Vercel / Neon logins.

## Day 2 — Production pipeline + team invites

**Goal:** Relay runs on a real URL backed by Neon, and a second person can join
a workspace through a single-use invite link.

### 2.1 Deploy pipeline **[needs accounts]**
- Create a GitHub repo for `relay`, push `main`.
- Create a Neon project (Postgres 17), copy the **pooled** connection string.
- Import the repo into Vercel; set `DATABASE_URL`, `BETTER_AUTH_SECRET` (fresh
  value), `BETTER_AUTH_URL=https://<project>.vercel.app`.
- Run `npm run db:migrate` against Neon (locally with `DATABASE_URL` in
  `.env.local`, or as a release step).
- **Accept:** sign-up → onboarding → workspace → sign-out → sign-in works on the
  Vercel URL; sessions persist across cold starts; `/app/<other-slug>` returns
  404.

### 2.2 Invite links (no email required)
- Schema already present: `invitation(id, workspace_id, email?, role,
  token_hash, invited_by_id, expires_at, accepted_at, accepted_by_id)`.
- Service `createInvite(userId, workspaceId, { role })`: owner-only; generates
  32-byte random token, stores SHA-256 hash, 7-day expiry, logs `member.invited`.
- Route `GET /invite/[token]`: hashes token, loads pending invite; if anonymous,
  redirects to `/sign-in?next=/invite/<token>` (and sign-up link preserves
  `next`). After auth, shows workspace name, inviter, and **Accept invite**.
- Service `acceptInvite(userId, token)`: single transaction — validate hash
  exists, not accepted, not expired; reject if already a member (friendly
  message); insert `membership`; mark invitation accepted; log `member.joined`.
- Team page `/app/[slug]/team`: members with roles and join dates; owner sees
  invite form (role select) and generated link with copy button; pending
  invites list with expiry. Members see read-only list.
- `signInAction` / `signUpAction` honor a validated relative `next` param and
  never redirect off-site.
- **Accept:** two accounts can join the same workspace; reused/expired tokens
  show explicit errors; non-owners cannot create invites; a member of workspace
  A cannot accept into B with A's role.
- **Tests:** `createInvite` owner check + token hashed (raw token absent from
  DB); `acceptInvite` success/reuse/expiry/already-member; E2E two-user invite
  journey.

### 2.3 Navigation unlock
- Turn **Team** into a real link in sidebar + mobile nav; keep other items
  locked until their day.
- **Tests:** E2E asserts Team link navigates and active state is correct.

## Day 3 — Handoffs: create, supersede, carry forward

**Goal:** A workspace can hold exactly one active handoff, and unresolved items
survive supersession.

### 3.1 Domain services (`src/server/handoffs.ts`)
- `createHandoff(userId, workspaceId, { title, summary?, items[] })` in one
  transaction:
  1. Verify membership.
  2. Find active handoff (`FOR UPDATE` or rely on partial unique index + retry).
  3. Insert new handoff `active`; if an active one existed, set it `completed`.
  4. For each `open|acknowledged` item in the outgoing handoff: mark
     `carried_forward`, insert a copy in the new handoff with `status='open'`,
     `carried_from_item_id=<old id>`, preserving title/details/priority/owner/due
     time; clear acknowledgement fields; log `item.carried_forward` and
     `handoff.created`.
  5. Items already `resolved` stay in the old handoff untouched.
- Partial unique index `handoff_one_active_per_workspace` is the backstop for
  concurrent creates; catch unique violation and return a friendly retry error.
- **Accept:** creating handoff #2 while #1 has 2 unresolved + 1 resolved items
  yields: #1 `completed` with 1 resolved, 2 `carried_forward`; #2 `active` with
  2 `open` copies linked via `carried_from_item_id`; activity log records both.
- **Tests:** integration tests for carry-forward, no carry when all resolved,
  first handoff creation, double-supersession (A→B→C), concurrent create guard.

### 3.2 UI
- `/app/[slug]/handoffs/new`: title, summary, repeatable item rows (title,
  optional details, priority, optional owner dropdown, optional due datetime).
  Client component manages rows; server action validates with Zod.
- "New handoff" button on overview; active handoff card on overview shows title,
  summary, item counts (open / acknowledged / resolved), and link to detail.
- Unlock **Handoffs** in nav (index + new + detail route skeleton).
- **Accept:** creating a handoff redirects to `/app/[slug]/handoffs/[id]`; new
  handoff validates at least one item; empty state disappears from overview.

## Day 4 — Acknowledgement, resolution, receipts

**Goal:** The incoming shift can prove it saw every item, and item state changes
are safe and audited.

### 4.1 Item services (`src/server/handoff-items.ts`)
- `acknowledgeItem(userId, itemId)`: member of item's workspace; only from
  `open`; sets `acknowledged`, `acknowledgedById`, `acknowledgedAt`; logs
  `item.acknowledged`. Idempotent-friendly error if already acknowledged.
- `resolveItem(userId, itemId)`: from `open` or `acknowledged`; sets `resolved`,
  `resolvedById`, `resolvedAt`; logs `item.resolved`.
- `reopenItem(userId, itemId)`: only from `resolved`; clears resolution fields,
  returns to `open`; logs `item.reopened`.
- `addItem(userId, handoffId, input)`: only into the workspace's **active**
  handoff; validates with shared item Zod schema; logs item creation.
- Every transition validates current status server-side; invalid transitions
  return a typed error and write nothing.
- **Accept:** state machine table from `product-spec.md` holds under integration
  tests, including cross-workspace denial and cross-tenant item IDs.

### 4.2 Handoff detail UI
- `/app/[slug]/handoffs/[id]`: title, shift window, summary, status badge,
  author, created time; items grouped or filterable by status with counts.
- Each item: priority chip, title, details, owner, due time, receipt line
  ("Maya acknowledged at 19:42"), carried-from link when applicable, and the
  valid action buttons for its state (Acknowledge / Resolve / Reopen).
- Server actions wrap services; `revalidatePath` on the handoff and overview;
  pending states + error toasts/inline alerts; optimistic UI optional.
- Add-item form on active handoffs.
- **Accept:** E2E completes acknowledge → resolve → reopen → resolve and sees
  receipts and counters update; buttons never offer invalid transitions.

## Day 5 — History and activity feed

**Goal:** Nothing disappears; the story of any item or handoff can be traced.

### 5.1 Handoff history
- `/app/[slug]/handoffs`: active handoff pinned first, then completed handoffs
  newest first with counts (resolved vs carried) and creator; empty state.
- Completed handoff pages are read-only with a clear "Completed" banner and
  links to the handoff that carried each item forward (query by
  `carried_from_item_id`).
- **Accept:** after two supersessions, three handoffs appear in order and the
  chain of a repeatedly carried item is navigable.

### 5.2 Activity feed
- `/app/[slug]/activity`: paginated (cursor or `?page=`) newest-first list of
  `activity_log` entries, human-readable per action type, actor avatar/initials,
  relative + absolute timestamps; members only.
- Add item-creation action (`item.created`) to the activity constants.
- Unlock **Activity** in nav.
- **Accept:** every Day 2–4 mutation type appears with correct actor and link
  target; no raw JSON shown.

### 5.3 Overview upgrade
- Replace the Day 1 empty state with live data: active handoff summary + item
  status counts + recent activity (last 5) + getting-started checklist that
  checks off completed steps; keep the existing empty state when there is no
  handoff.
- **Accept:** overview matches the database after actions without manual
  refresh.

## Day 6 — In-app notifications + workspace settings

**Goal:** People know when something needs them without email.

### 6.1 Notifications
- Add `notification` table via Drizzle migration: `id`, `workspace_id`,
  `user_id` (recipient), `actor_id`, `type`
  (`item.acknowledged | item.resolved | item.reopened | item.carried`),
  `handoff_id`, `item_id`, `read_at`, `created_at`, index on
  `(user_id, read_at, created_at)`.
- Create notifications in the same transaction as the triggering item action:
  - item author is notified when someone else acknowledges or resolves it;
  - if the author acts on their own item, no self-notification;
  - carried-forward items notify the original author once per new handoff.
- Header bell with unread count (server-rendered, refreshed via
  `router.refresh()` after actions). `/app/[slug]/notifications` or dropdown
  panel lists notifications, marks read on open, "Mark all read".
- **Accept:** two-user E2E: account A writes handoff, account B acknowledges →
  A sees unread notification with actor + item title; B gets none for own
  action; unread count clears after reading.

### 6.2 Settings and account basics
- `/app/[slug]/settings`: owner can rename workspace (slug unchanged; log
  `workspace.renamed`) and rotate/revoke pending invites; all members can see
  workspace details. Owner cannot demote/remove the last owner (guard).
- `/account` or menu: change display name, change password (Better Auth
  `changePassword` with current-password check), sign out of all sessions
  (`revokeSessions`).
- Unlock **Settings** in nav; add user menu.
- **Accept:** rename reflects in sidebar + page titles after revalidate; wrong
  current password rejected; another user's session cannot be revoked.

## Day 7 — Hardening, launch, and case study

**Goal:** Relay is presentable to a hiring manager as a finished flagship.

### 7.1 Hardening
- Rate limiting for auth + invite acceptance (Better Auth built-in limits
  verified; add minimal DB-backed or edge limiter for invite endpoints if
  needed).
- Zod error mapping audit on all actions; ensure no raw DB errors leak.
- Loading skeletons (`loading.tsx`) for app routes; error boundaries
  (`error.tsx`); friendly `not-found.tsx`.
- Accessibility pass: keyboard order, focus rings, labels, color contrast,
  reduced-motion; run axe via Playwright if feasible.
- Metadata: per-page titles/descriptions, Open Graph image for landing
  (`opengraph-image.tsx`), favicon already present.
- Security checklist: cookies `Secure` in prod via Better Auth URL, no secrets
  in client bundles, server actions validate membership, no IDOR on item IDs.
- **Accept:** zero lint/type/test errors; production build clean; E2E suite
  green against a fresh database.

### 7.2 Demo and documentation
- `scripts/seed-demo.ts` (`npm run db:seed:demo`): deterministic demo workspace
  with owner + member accounts, two handoffs showing carry-forward, mixed item
  states, and activity history. Refuses to run when `DATABASE_URL` is set
  unless `ALLOW_SEED=1`.
- Update README with live URL, GIF/screenshot placeholders, architecture
  summary, demo credentials (demo only).
- Record a 60–90 second walkthrough (sign up → invite → handoff → acknowledge →
  carry forward).
- **Accept:** fresh clone → `npm install && npm run db:migrate && npm run dev`
  reproduces the demo; seeded workspace matches the demo script.

### 7.3 Case study draft (feeds portfolio Days 8–14)
- `docs/case-study.md`: problem, constraints (no domain, free tier, solo),
  architecture decisions and tradeoffs (PGlite/Neon, partial unique index,
  carry-forward transaction, receipts), what shipped each day, what broke and
  how it was fixed, what's next. Only real numbers from real sources (test
  counts, migration counts) — no invented users or uptime.
- **Accept:** a reviewer who has never seen the repo understands the product
  and the engineering decisions in five minutes.

## Definition of done (every day)
1. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
2. New service logic has integration tests against real Postgres semantics.
3. Deployed to the Vercel preview/production URL (once Day 2.1 is done).
4. Committed with a message describing the slice; working tree clean.
5. No fake data, metrics, or features in UI.

## Demo script for Day 7 (target)
1. Open landing page → Start your workspace → sign up as Maya → create
   "Bluebird Cafe · Downtown".
2. Copy invite link → open in a second browser profile → sign up as Sam →
   accept → land in workspace.
3. Maya writes handoff "Evening → Morning" with 3 items (fridge 9°C — high;
   pastry delivery short — medium; blender blade — low).
4. Sam acknowledges the pastry item (Maya gets a notification), resolves the
   fridge item, leaves the blender item open.
5. Maya writes "Morning → Evening": blender item is carried forward with its
   origin linked; the completed handoff shows 1 resolved + 1 carried; activity
   feed tells the whole story.
