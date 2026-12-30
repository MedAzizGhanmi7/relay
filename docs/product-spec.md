# Relay — Product Spec

> **The shift ends. Nothing gets lost.**

Relay is a shift-handoff log for small teams. It replaces the end-of-shift group
chat dump with one structured, acknowledged handoff that carries unresolved work
forward.

## 1. The problem

Small teams that run in shifts — cafes, labs, support desks, warehouses, hotel
front desks, studios — hand work between people who are not in the room at the
same time. Today that handoff usually lives in:

- a long message in a group chat that scrolls away by the next shift,
- a paper note that never says whether anyone read it,
- a personal to-do list that leaves with the person who wrote it.

The failure is almost never "nobody wrote it down". It is that **nobody knows
whether the next shift actually saw it**, and work that is still open quietly
disappears when the next handoff is written.

## 2. The product in one paragraph

Each workspace has **at most one active handoff**. The outgoing shift writes the
open items. The incoming shift **acknowledges** each one (a receipt: who saw it,
and when) and **resolves** it when done. When the next handoff is created, it
supersedes the previous one: anything still open or acknowledged is **carried
forward** into the new handoff automatically, linked to its origin, so it cannot
be dropped or retyped. Every action lands in an append-only activity log.

## 3. Who it is for

| Team | Typical shift change | What "open item" looks like |
| --- | --- | --- |
| Cafe / bakery | Morning ↔ evening | Fridge reading 9°C; delivery short two trays |
| Lab | Day ↔ night | Incubator check pending; sample awaiting pickup |
| Support desk | Follow-the-sun | Ticket waiting on billing; customer callback promised |
| Warehouse | Early ↔ late | Loading dock door needs repair; pallet count off |
| Hotel front desk | AM ↔ PM | Room 214 AC ticket; guest expects a late check-in |
| Studio | Day ↔ after-hours | Render queue stalled; client feedback awaiting review |

**Primary persona:** the shift lead who writes or receives the handoff. They are
not an admin and do not want to configure a project-management tool. They want
the next shift to know exactly what still needs a hand.

## 4. Core concepts

| Concept | Definition | Key rules |
| --- | --- | --- |
| **Workspace** | A team or location. Top-level tenant boundary. | Every row in the domain belongs to exactly one workspace. URL: `/app/[slug]`. |
| **Membership** | Links a `user` to a `workspace` with role `owner` or `member`. | Creator becomes `owner` in the same transaction as workspace creation. |
| **Invitation** | Single-use invite link to join a workspace. | Only the SHA-256 hash of the token is stored. Invites are the no-email path. |
| **Handoff** | One handover between shifts. | **At most one `active` handoff per workspace** (enforced by a partial unique index). |
| **Handoff item** | One open piece of work in a handoff. | Has title, optional details, priority (`low`/`medium`/`high`/`urgent`), optional owner, optional due time. |
| **Activity log** | Append-only audit trail of workspace events. | Written in the same transaction as the action it describes. |

### Handoff lifecycle

```
active ──(next handoff created / explicit complete)──▶ completed
```

- A workspace can start with zero handoffs.
- Creating a handoff while another is active **supersedes** it inside one
  transaction.
- Completed handoffs stay readable as history.

### Item lifecycle

```
            ┌──────────── acknowledged ────────────┐
            │               ▲    │                 ▼
          open ─────────────┘    └────────────▶ resolved
            │                                     │
            │                                (reopen)
            │◀────────────────────────────────────┘
            │
            └──▶ carried_forward   (on supersession, if status was open or acknowledged)
```

Rules:

1. New items are `open`.
2. `open → acknowledged` records `acknowledgedBy` and `acknowledgedAt`.
3. `open | acknowledged → resolved` records `resolvedBy` and `resolvedAt`.
4. `resolved → open` (reopen) clears the resolution fields; both actions are
   logged.
5. On supersession, every item still `open` or `acknowledged` in the outgoing
   handoff becomes `carried_forward`, and a **new** item is inserted into the
   incoming handoff with `carriedFromItemId` pointing at the original.
   - One carried item per source item: enforced by a unique index on
     `carried_from_item_id`.
   - The new item starts as `open` — the new incoming shift must acknowledge it
     again. Acknowledgement does not transfer across shifts.
6. No other transitions are valid. Invalid transitions are rejected in the
   service layer (not just hidden in the UI).

## 5. User flows

### F1 — Sign up and create a workspace (shipped Day 1)

1. Visitor lands on `/` and chooses **Start your workspace**.
2. `/sign-up`: name, email, password (8–72 chars, at least one letter and one
   number), confirm password. Server action validates with Zod, then calls
   Better Auth `signUpEmail` (which also creates the session).
3. Redirect to `/onboarding`. If the user already has a workspace, this page
   redirects to the first workspace instead.
4. User names the workspace. Server action validates, builds a slug
   `name-slug + 6-char random suffix`, and in one transaction inserts the
   workspace, an `owner` membership, and a `workspace.created` activity record.
5. Redirect to `/app/[slug]` showing the Day 1 empty state: no active handoff,
   setup checklist, workspace details.
6. Any workspace the user is not a member of returns **404** (not 403), so
   slugs do not leak across tenants.
7. Returning users go to `/sign-in`; after sign-in they land on their first
   workspace or `/onboarding`. Signed-in visitors who open `/sign-in` or
   `/sign-up` are redirected to their workspace (or onboarding) automatically.

### F2 — Invite a teammate (Day 2)

1. Owner opens Team and creates an invite link (role `member`, optional expiry).
2. Raw token appears once in a copyable URL `/invite/[token]`.
3. Invitee opens the link. If signed out, they sign in or sign up first and
   return to the invite. Accepting inserts the membership, marks the invitation
   accepted, and logs `member.joined` — all in one transaction. Reuse, expiry,
   and already-a-member cases show clear errors.

### F3 — Write the first handoff (Day 3)

1. From the workspace overview, a member chooses **New handoff**.
2. They give the handoff a title (e.g. "Evening → Morning"), a short summary,
   and add items (title, details, priority, optional owner from workspace
   members, optional due time).
3. Saving creates the handoff as `active`. If another handoff was active, the
   supersession rules above run in the same transaction.
4. Redirect to the handoff page showing items grouped by status.

### F4 — Incoming shift acknowledges and resolves (Day 4)

1. Incoming member opens the active handoff and sees each item with a clear
   status.
2. **Acknowledge** sets `acknowledged` with a receipt. **Resolve** closes it.
   **Reopen** undoes a resolve. Every action writes an activity record.
3. Items carried from an earlier handoff display their origin link.
4. Authorized members can add an item to the active handoff mid-shift.

### F5 — Carry forward and review history (Day 5)

1. Creating the next handoff automatically carries unresolved items (service
   logic, covered by integration tests; UI marks carried items).
2. Handoff history lists active and completed handoffs; each has a read-only
   detail page.
3. Activity feed shows the workspace audit trail, newest first.

### F6 — Notifications without email (Day 6)

In-app notification centre: acknowledgement receipts for the author and
resolutions for the owner, plus an unread badge. No email dependency while the
project has no domain.

## 6. Out of scope for v1

- Billing, plans, and usage limits.
- Email delivery (Resend is a later, additive channel).
- Real-time collaboration / websockets.
- Native mobile apps.
- File attachments and rich-text editing.
- SSO / enterprise SCIM.
- Cross-workspace analytics or reporting exports.

## 7. What "good" looks like (Day 7 demo)

- A stranger can sign up, create a workspace, invite a second account, write a
  handoff, acknowledge and resolve items, and see unresolved items carry into
  the next handoff — without anyone explaining it.
- Every mutation is authorization-checked server-side, tenant-scoped, and
  audited.
- Invalid state transitions are impossible through the service layer and are
  covered by tests.
- The landing page tells the same story the product delivers — no fake logos,
  no invented metrics, no testimonials.
