import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import type { Database } from "@/db";
import * as schema from "@/db/schema";
import {
  activityLog,
  handoff,
  handoffItem,
  membership,
  user,
} from "@/db/schema";
import { ACTIVITY_ACTIONS } from "@/lib/activity";
import {
  acknowledgeItem,
  addItem,
  HandoffItemError,
  reopenItem,
  resolveItem,
  type HandoffItemAction,
  type HandoffItemErrorCode,
  type HandoffItemStatus,
} from "./handoff-items";
import { createHandoff, getHandoffDetail } from "./handoffs";
import { createWorkspaceForUser } from "./workspaces";

let client: PGlite;
let db: Database;

const OWNER_ID = "user-owner";
const MEMBER_ID = "user-member";
const OUTSIDER_ID = "user-outsider";
const OTHER_OWNER_ID = "user-other-owner";

beforeAll(async () => {
  client = new PGlite("memory://");
  const pgliteDb = drizzle(client, { schema });
  await migrate(pgliteDb, {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
  db = pgliteDb as unknown as Database;

  await db.insert(user).values([
    { id: OWNER_ID, name: "Alex Morgan", email: "alex@example.com" },
    { id: MEMBER_ID, name: "Jordan Lee", email: "jordan@example.com" },
    { id: OUTSIDER_ID, name: "Sam Rivera", email: "sam@example.com" },
    { id: OTHER_OWNER_ID, name: "Riley Chen", email: "riley@example.com" },
  ]);
});

afterAll(async () => {
  await client.close();
});

async function setupWorkspace(
  name: string,
  options: { withMember?: boolean; ownerId?: string } = {},
) {
  const created = await createWorkspaceForUser(
    options.ownerId ?? OWNER_ID,
    name,
    db,
  );
  if (options.withMember !== false) {
    await db.insert(membership).values({
      workspaceId: created.id,
      userId: MEMBER_ID,
      role: "member",
    });
  }
  return created;
}

async function itemRows(handoffId: string) {
  return db
    .select()
    .from(handoffItem)
    .where(eq(handoffItem.handoffId, handoffId))
    .orderBy(asc(handoffItem.createdAt), asc(handoffItem.id));
}

async function itemRow(itemId: string) {
  const [row] = await db
    .select()
    .from(handoffItem)
    .where(eq(handoffItem.id, itemId))
    .limit(1);
  return row!;
}

async function activityRows(workspaceId: string) {
  return db
    .select()
    .from(activityLog)
    .where(eq(activityLog.workspaceId, workspaceId));
}

function findItem<T extends { title: string }>(items: T[], title: string): T {
  const found = items.find((item) => item.title === title);
  if (!found) throw new Error(`Expected item titled "${title}"`);
  return found;
}

async function expectItemError(
  promise: Promise<unknown>,
  code: HandoffItemErrorCode,
) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(HandoffItemError);
  expect((error as HandoffItemError).code).toBe(code);
  return error as HandoffItemError;
}

function transitionFor(
  action: HandoffItemAction,
  userId: string,
  itemId: string,
) {
  if (action === "acknowledge") return acknowledgeItem(userId, itemId, db);
  if (action === "resolve") return resolveItem(userId, itemId, db);
  return reopenItem(userId, itemId, db);
}

describe("item lifecycle", () => {
  it("acknowledges, resolves, reopens, and re-resolves with receipts and activity", async () => {
    const ws = await setupWorkspace("Lifecycle Lab");
    const created = await createHandoff(
      OWNER_ID,
      ws.id,
      {
        title: "Evening → Morning",
        items: [
          { title: "Fridge reading 9°C", priority: "urgent" },
          { title: "Pastry case low", priority: "low" },
        ],
      },
      db,
    );
    const [fridge, pastry] = await itemRows(created.id);

    const acked = await acknowledgeItem(MEMBER_ID, fridge!.id, db);
    expect(acked.status).toBe("acknowledged");
    expect(acked.acknowledgedById).toBe(MEMBER_ID);
    expect(acked.acknowledgedAt).toBeInstanceOf(Date);
    expect(acked.resolvedById).toBeNull();
    expect(acked.resolvedAt).toBeNull();

    expect(await itemRow(pastry!.id)).toMatchObject({ status: "open" });

    const ackLogs = (await activityRows(ws.id)).filter(
      (row) => row.action === ACTIVITY_ACTIONS.itemAcknowledged,
    );
    expect(ackLogs).toHaveLength(1);
    expect(ackLogs[0]).toMatchObject({
      workspaceId: ws.id,
      actorId: MEMBER_ID,
      handoffId: created.id,
      itemId: fridge!.id,
      metadata: {
        title: "Fridge reading 9°C",
        handoffId: created.id,
        handoffSequence: 1,
        previousStatus: "open",
      },
    });

    // Acknowledging twice is rejected and writes nothing.
    const logsBeforeDuplicate = await activityRows(ws.id);
    const duplicate = await expectItemError(
      acknowledgeItem(OWNER_ID, fridge!.id, db),
      "invalid_transition",
    );
    expect(duplicate.currentStatus).toBe("acknowledged");
    expect(duplicate.message).toBe("This item is already acknowledged.");
    expect(await itemRow(fridge!.id)).toEqual(acked);
    expect(await activityRows(ws.id)).toHaveLength(logsBeforeDuplicate.length);

    // resolving from acknowledged preserves the acknowledgement receipt.
    const resolved = await resolveItem(OWNER_ID, fridge!.id, db);
    expect(resolved.status).toBe("resolved");
    expect(resolved.resolvedById).toBe(OWNER_ID);
    expect(resolved.resolvedAt).toBeInstanceOf(Date);
    expect(resolved.acknowledgedById).toBe(MEMBER_ID);
    expect(resolved.acknowledgedAt?.toISOString()).toBe(
      acked.acknowledgedAt?.toISOString(),
    );

    const resolveLogs = (await activityRows(ws.id)).filter(
      (row) => row.action === ACTIVITY_ACTIONS.itemResolved,
    );
    expect(resolveLogs).toHaveLength(1);
    expect(resolveLogs[0]).toMatchObject({
      actorId: OWNER_ID,
      handoffId: created.id,
      itemId: fridge!.id,
      metadata: {
        title: "Fridge reading 9°C",
        handoffSequence: 1,
        previousStatus: "acknowledged",
      },
    });

    // Reopen clears both receipts and returns a clean open item.
    const reopened = await reopenItem(MEMBER_ID, fridge!.id, db);
    expect(reopened.status).toBe("open");
    expect(reopened.acknowledgedById).toBeNull();
    expect(reopened.acknowledgedAt).toBeNull();
    expect(reopened.resolvedById).toBeNull();
    expect(reopened.resolvedAt).toBeNull();

    const reopenLogs = (await activityRows(ws.id)).filter(
      (row) => row.action === ACTIVITY_ACTIONS.itemReopened,
    );
    expect(reopenLogs).toHaveLength(1);
    expect(reopenLogs[0]).toMatchObject({
      actorId: MEMBER_ID,
      handoffId: created.id,
      itemId: fridge!.id,
      metadata: { previousStatus: "resolved" },
    });

    // Resolving straight from open (no acknowledgement) is valid.
    const resolvedAgain = await resolveItem(OWNER_ID, fridge!.id, db);
    expect(resolvedAgain.status).toBe("resolved");
    expect(resolvedAgain.acknowledgedById).toBeNull();
    expect(resolvedAgain.acknowledgedAt).toBeNull();
    expect(resolvedAgain.resolvedById).toBe(OWNER_ID);

    const allResolveLogs = (await activityRows(ws.id)).filter(
      (row) => row.action === ACTIVITY_ACTIONS.itemResolved,
    );
    expect(allResolveLogs).toHaveLength(2);
    expect(allResolveLogs[1]!.metadata).toMatchObject({
      previousStatus: "open",
    });

    // Resolving twice is rejected and writes nothing.
    const logsBeforeDupResolve = await activityRows(ws.id);
    const dupResolve = await expectItemError(
      resolveItem(MEMBER_ID, fridge!.id, db),
      "invalid_transition",
    );
    expect(dupResolve.currentStatus).toBe("resolved");
    expect(dupResolve.message).toBe("This item is already resolved.");
    expect(await itemRow(fridge!.id)).toEqual(resolvedAgain);
    expect(await activityRows(ws.id)).toHaveLength(
      logsBeforeDupResolve.length,
    );

    // Reopen then acknowledge again to confirm the full cycle restarts.
    await reopenItem(OWNER_ID, fridge!.id, db);
    const reAcked = await acknowledgeItem(MEMBER_ID, fridge!.id, db);
    expect(reAcked.status).toBe("acknowledged");
    expect(reAcked.acknowledgedById).toBe(MEMBER_ID);
  });

  it("holds the full state machine matrix and never offers an invalid transition", async () => {
    const cases: {
      start: HandoffItemStatus;
      action: HandoffItemAction;
      allowed: boolean;
      errorCode?: HandoffItemErrorCode;
    }[] = [
      { start: "open", action: "acknowledge", allowed: true },
      { start: "open", action: "resolve", allowed: true },
      {
        start: "open",
        action: "reopen",
        allowed: false,
        errorCode: "invalid_transition",
      },
      {
        start: "acknowledged",
        action: "acknowledge",
        allowed: false,
        errorCode: "invalid_transition",
      },
      { start: "acknowledged", action: "resolve", allowed: true },
      {
        start: "acknowledged",
        action: "reopen",
        allowed: false,
        errorCode: "invalid_transition",
      },
      {
        start: "resolved",
        action: "acknowledge",
        allowed: false,
        errorCode: "invalid_transition",
      },
      {
        start: "resolved",
        action: "resolve",
        allowed: false,
        errorCode: "invalid_transition",
      },
      { start: "resolved", action: "reopen", allowed: true },
      {
        start: "carried_forward",
        action: "acknowledge",
        allowed: false,
        errorCode: "handoff_not_active",
      },
      {
        start: "carried_forward",
        action: "resolve",
        allowed: false,
        errorCode: "handoff_not_active",
      },
      {
        start: "carried_forward",
        action: "reopen",
        allowed: false,
        errorCode: "handoff_not_active",
      },
    ];

    const expectedActions: Record<HandoffItemAction, string> = {
      acknowledge: ACTIVITY_ACTIONS.itemAcknowledged,
      resolve: ACTIVITY_ACTIONS.itemResolved,
      reopen: ACTIVITY_ACTIONS.itemReopened,
    };

    for (const testCase of cases) {
      const label = `${testCase.start} → ${testCase.action}`;
      const ws = await setupWorkspace(`Matrix ${label}`);
      const created = await createHandoff(
        OWNER_ID,
        ws.id,
        {
          title: `Matrix ${label}`,
          items: [{ title: `Item for ${label}` }],
        },
        db,
      );
      const [item] = await itemRows(created.id);
      const itemId = item!.id;

      // Put the item (and, for carried_forward, its handoff) in the starting state.
      if (testCase.start === "acknowledged") {
        await db
          .update(handoffItem)
          .set({
            status: "acknowledged",
            acknowledgedById: MEMBER_ID,
            acknowledgedAt: new Date("2026-12-31T18:00:00.000Z"),
          })
          .where(eq(handoffItem.id, itemId));
      } else if (testCase.start === "resolved") {
        await db
          .update(handoffItem)
          .set({
            status: "resolved",
            resolvedById: OWNER_ID,
            resolvedAt: new Date("2026-12-31T19:00:00.000Z"),
          })
          .where(eq(handoffItem.id, itemId));
      } else if (testCase.start === "carried_forward") {
        await db
          .update(handoff)
          .set({
            status: "completed",
            completedById: OWNER_ID,
            completedAt: new Date("2026-12-31T19:30:00.000Z"),
          })
          .where(eq(handoff.id, created.id));
        await db
          .update(handoffItem)
          .set({ status: "carried_forward" })
          .where(eq(handoffItem.id, itemId));
      }

      const before = await itemRow(itemId);
      const logsBefore = await activityRows(ws.id);

      if (testCase.allowed) {
        const updated = await transitionFor(testCase.action, MEMBER_ID, itemId);

        if (testCase.action === "acknowledge") {
          expect(updated.status, label).toBe("acknowledged");
          expect(updated.acknowledgedById, label).toBe(MEMBER_ID);
          expect(updated.acknowledgedAt, label).toBeInstanceOf(Date);
          expect(updated.resolvedById, label).toBeNull();
          expect(updated.resolvedAt, label).toBeNull();
        } else if (testCase.action === "resolve") {
          expect(updated.status, label).toBe("resolved");
          expect(updated.resolvedById, label).toBe(MEMBER_ID);
          expect(updated.resolvedAt, label).toBeInstanceOf(Date);
          if (testCase.start === "acknowledged") {
            expect(updated.acknowledgedById, label).toBe(MEMBER_ID);
            expect(updated.acknowledgedAt, label).toBeInstanceOf(Date);
          } else {
            expect(updated.acknowledgedById, label).toBeNull();
            expect(updated.acknowledgedAt, label).toBeNull();
          }
        } else {
          expect(updated.status, label).toBe("open");
          expect(updated.acknowledgedById, label).toBeNull();
          expect(updated.acknowledgedAt, label).toBeNull();
          expect(updated.resolvedById, label).toBeNull();
          expect(updated.resolvedAt, label).toBeNull();
        }

        expect(await itemRow(itemId), label).toEqual(updated);

        const logsAfter = await activityRows(ws.id);
        expect(logsAfter, label).toHaveLength(logsBefore.length + 1);
        const newLogs = logsAfter.filter(
          (row) => row.itemId === itemId && row.id !== undefined,
        ).filter(
          (row) =>
            !logsBefore.some((existing) => existing.id === row.id),
        );
        expect(newLogs, label).toHaveLength(1);
        expect(newLogs[0], label).toMatchObject({
          workspaceId: ws.id,
          actorId: MEMBER_ID,
          handoffId: created.id,
          itemId,
          action: expectedActions[testCase.action],
          metadata: {
            title: `Item for ${label}`,
            handoffId: created.id,
            handoffSequence: 1,
            previousStatus: testCase.start,
          },
        });
      } else {
        const error = await expectItemError(
          transitionFor(testCase.action, MEMBER_ID, itemId),
          testCase.errorCode!,
        );
        expect(error.currentStatus, label).toBe(testCase.start);
        expect(await itemRow(itemId), label).toEqual(before);
        expect(await activityRows(ws.id), label).toHaveLength(
          logsBefore.length,
        );
      }
    }
  });

  it("denies outsiders, cross-tenant ids, unknown ids, and foreign owners without writing", async () => {
    const wsA = await setupWorkspace("Tenant Gate A");
    const wsB = await setupWorkspace("Tenant Gate B", {
      withMember: false,
      ownerId: OTHER_OWNER_ID,
    });

    const handoffA = await createHandoff(
      OWNER_ID,
      wsA.id,
      { title: "A handoff", items: [{ title: "A item" }] },
      db,
    );
    const handoffB = await createHandoff(
      OTHER_OWNER_ID,
      wsB.id,
      { title: "B handoff", items: [{ title: "B item" }] },
      db,
    );
    const [itemA] = await itemRows(handoffA.id);
    const [itemB] = await itemRows(handoffB.id);
    const logsA = await activityRows(wsA.id);
    const logsB = await activityRows(wsB.id);

    // Outsider and a member of a different workspace cannot touch workspace B.
    for (const caller of [OUTSIDER_ID, MEMBER_ID]) {
      for (const action of [
        "acknowledge",
        "resolve",
        "reopen",
      ] as const) {
        await expectItemError(
          transitionFor(action, caller, itemB!.id),
          "not_member",
        );
      }
      await expectItemError(
        addItem(caller, handoffB.id, { title: "Injected item" }, db),
        "not_member",
      );
    }

    // Outsider cannot touch workspace A either.
    for (const action of ["acknowledge", "resolve", "reopen"] as const) {
      await expectItemError(
        transitionFor(action, OUTSIDER_ID, itemA!.id),
        "not_member",
      );
    }
    await expectItemError(
      addItem(OUTSIDER_ID, handoffA.id, { title: "Injected item" }, db),
      "not_member",
    );

    expect(await itemRows(handoffB.id)).toEqual([itemB]);
    expect(await itemRows(handoffA.id)).toEqual([itemA]);
    expect(await activityRows(wsA.id)).toHaveLength(logsA.length);
    expect(await activityRows(wsB.id)).toHaveLength(logsB.length);

    // Malformed and unknown ids look like misses, not database errors.
    for (const badId of [
      "not-a-uuid",
      "00000000-0000-4000-8000-000000000000",
    ]) {
      for (const action of ["acknowledge", "resolve", "reopen"] as const) {
        await expectItemError(
          transitionFor(action, OWNER_ID, badId),
          "not_found",
        );
      }
      await expectItemError(
        addItem(OWNER_ID, badId, { title: "Ghost item" }, db),
        "not_found",
      );
    }

    // Owners must be members of the same workspace as the handoff.
    await expectItemError(
      addItem(
        OWNER_ID,
        handoffA.id,
        { title: "Foreign owner", ownerId: OTHER_OWNER_ID },
        db,
      ),
      "invalid_owner",
    );
    await expectItemError(
      addItem(
        OWNER_ID,
        handoffA.id,
        { title: "Unknown owner", ownerId: "no-such-user" },
        db,
      ),
      "invalid_owner",
    );
    expect(await itemRows(handoffA.id)).toEqual([itemA]);
    expect(await activityRows(wsA.id)).toHaveLength(logsA.length);
  });
});

describe("addItem", () => {
  it("adds open items only to the active handoff and keeps them last in order", async () => {
    const ws = await setupWorkspace("Mid-shift Lab");
    const dueAt = new Date("2027-01-02T09:30:00.000Z");
    const created = await createHandoff(
      OWNER_ID,
      ws.id,
      {
        title: "Active shift",
        items: [{ title: "Original item", priority: "low" }],
      },
      db,
    );
    const [original] = await itemRows(created.id);

    const addedFirst = await addItem(
      OWNER_ID,
      created.id,
      {
        title: "  Added first  ",
        details: "  Extra context  ",
        priority: "urgent",
        ownerId: MEMBER_ID,
        dueAt,
      },
      db,
    );

    expect(addedFirst).toMatchObject({
      workspaceId: ws.id,
      handoffId: created.id,
      title: "Added first",
      details: "Extra context",
      priority: "urgent",
      status: "open",
      ownerId: MEMBER_ID,
      carriedFromItemId: null,
      createdById: OWNER_ID,
      acknowledgedById: null,
      acknowledgedAt: null,
      resolvedById: null,
      resolvedAt: null,
    });
    expect(addedFirst.dueAt?.toISOString()).toBe(dueAt.toISOString());
    expect(addedFirst.createdAt.getTime()).toBeGreaterThanOrEqual(
      original!.createdAt.getTime(),
    );

    // Second add happens immediately; it must still sort after the first.
    const addedSecond = await addItem(
      MEMBER_ID,
      created.id,
      { title: "Added second" },
      db,
    );
    expect(addedSecond).toMatchObject({
      title: "Added second",
      details: null,
      priority: "medium",
      status: "open",
      ownerId: null,
      dueAt: null,
      createdById: MEMBER_ID,
    });
    expect(addedSecond.createdAt.getTime()).toBeGreaterThan(
      addedFirst.createdAt.getTime(),
    );

    const rows = await itemRows(created.id);
    expect(rows.map((row) => row.title)).toEqual([
      "Original item",
      "Added first",
      "Added second",
    ]);

    const detail = await getHandoffDetail(ws.id, created.id, db);
    expect(detail).not.toBeNull();
    expect(detail!.items.map((item) => item.title)).toEqual([
      "Original item",
      "Added first",
      "Added second",
    ]);
    expect(detail!.counts).toMatchObject({ open: 3, total: 3 });

    const addedFirstDetail = findItem(detail!.items, "Added first");
    expect(addedFirstDetail).toMatchObject({
      ownerId: MEMBER_ID,
      ownerName: "Jordan Lee",
      priority: "urgent",
      details: "Extra context",
      carriedFrom: null,
    });
    expect(addedFirstDetail.dueAt?.toISOString()).toBe(dueAt.toISOString());

    const createdLogs = (await activityRows(ws.id)).filter(
      (row) => row.action === ACTIVITY_ACTIONS.itemCreated,
    );
    expect(createdLogs).toHaveLength(2);
    const firstLog = createdLogs.find(
      (row) => row.itemId === addedFirst.id,
    );
    expect(firstLog).toMatchObject({
      actorId: OWNER_ID,
      handoffId: created.id,
      itemId: addedFirst.id,
      metadata: {
        title: "Added first",
        handoffId: created.id,
        handoffSequence: 1,
        priority: "urgent",
      },
    });
    const secondLog = createdLogs.find(
      (row) => row.itemId === addedSecond.id,
    );
    expect(secondLog).toMatchObject({
      actorId: MEMBER_ID,
      metadata: { title: "Added second", priority: "medium" },
    });

    // Validation failures write nothing.
    const logsBeforeInvalid = await activityRows(ws.id);
    await expect(
      addItem(OWNER_ID, created.id, { title: "x" }, db),
    ).rejects.toBeInstanceOf(ZodError);
    expect(await itemRows(created.id)).toHaveLength(3);
    expect(await activityRows(ws.id)).toHaveLength(
      logsBeforeInvalid.length,
    );

    // Once superseded, the old handoff rejects new items...
    const next = await createHandoff(
      OWNER_ID,
      ws.id,
      { title: "Next shift", items: [{ title: "Fresh item" }] },
      db,
    );
    const logsAfterSupersede = await activityRows(ws.id);
    await expectItemError(
      addItem(OWNER_ID, created.id, { title: "Too late" }, db),
      "handoff_not_active",
    );
    const oldRows = await itemRows(created.id);
    expect(oldRows.map((row) => row.title)).toEqual([
      "Original item",
      "Added first",
      "Added second",
    ]);
    expect(oldRows.every((row) => row.status === "carried_forward")).toBe(
      true,
    );
    expect(await activityRows(ws.id)).toHaveLength(
      logsAfterSupersede.length,
    );

    // ...while the new active handoff accepts them.
    const addedToNext = await addItem(
      OWNER_ID,
      next.id,
      { title: "Still active" },
      db,
    );
    expect(addedToNext.status).toBe("open");
    expect(addedToNext.handoffId).toBe(next.id);
  });
});

describe("handoff detail receipts and origins", () => {
  it("exposes receipt names and carried-from handoff links", async () => {
    const ws = await setupWorkspace("Receipts Lab");
    const first = await createHandoff(
      OWNER_ID,
      ws.id,
      {
        title: "Day → Night",
        items: [
          {
            title: "Pass me along",
            details: "Handover context",
            priority: "high",
            ownerId: MEMBER_ID,
          },
          { title: "Stays resolved", priority: "low" },
        ],
      },
      db,
    );
    const firstItems = await itemRows(first.id);
    const passMeAlong = findItem(firstItems, "Pass me along");
    const staysResolved = findItem(firstItems, "Stays resolved");

    const acked = await acknowledgeItem(MEMBER_ID, passMeAlong.id, db);
    const resolved = await resolveItem(OWNER_ID, staysResolved.id, db);

    const detailOne = await getHandoffDetail(ws.id, first.id, db);
    expect(detailOne).not.toBeNull();
    const firstPass = findItem(detailOne!.items, "Pass me along");
    expect(firstPass).toMatchObject({
      status: "acknowledged",
      acknowledgedByName: "Jordan Lee",
      resolvedByName: null,
      carriedFrom: null,
      carriedTo: null,
      ownerName: "Jordan Lee",
    });
    expect(firstPass.acknowledgedAt?.toISOString()).toBe(
      acked.acknowledgedAt?.toISOString(),
    );

    const firstStays = findItem(detailOne!.items, "Stays resolved");
    expect(firstStays).toMatchObject({
      status: "resolved",
      acknowledgedAt: null,
      acknowledgedByName: null,
      resolvedByName: "Alex Morgan",
      carriedFrom: null,
      carriedTo: null,
    });
    expect(firstStays.resolvedAt?.toISOString()).toBe(
      resolved.resolvedAt?.toISOString(),
    );

    const second = await createHandoff(
      OWNER_ID,
      ws.id,
      { title: "Night → Day", items: [{ title: "Fresh item" }] },
      db,
    );

    const detailTwo = await getHandoffDetail(ws.id, second.id, db);
    expect(detailTwo).not.toBeNull();
    expect(detailTwo!.items.map((item) => item.title)).toEqual([
      "Pass me along",
      "Fresh item",
    ]);

    const carriedCopy = findItem(detailTwo!.items, "Pass me along");
    expect(carriedCopy).toMatchObject({
      status: "open",
      priority: "high",
      details: "Handover context",
      ownerName: "Jordan Lee",
      carriedFromItemId: passMeAlong.id,
      carriedFrom: {
        handoffId: first.id,
        sequence: 1,
        title: "Day → Night",
      },
      carriedTo: null,
      acknowledgedAt: null,
      acknowledgedByName: null,
      resolvedAt: null,
      resolvedByName: null,
    });
    // The resolved item stayed behind and was not copied.
    expect(
      detailTwo!.items.some((item) => item.title === "Stays resolved"),
    ).toBe(false);
    expect(findItem(detailTwo!.items, "Fresh item").carriedFrom).toBeNull();
    expect(findItem(detailTwo!.items, "Fresh item").carriedTo).toBeNull();

    // The completed handoff is read-only, including its resolved item.
    const detailOneAfter = await getHandoffDetail(ws.id, first.id, db);
    expect(detailOneAfter!.status).toBe("completed");
    expect(detailOneAfter!.counts).toMatchObject({
      resolved: 1,
      carriedForward: 1,
      open: 0,
      total: 2,
    });
    const firstPassAfter = findItem(
      detailOneAfter!.items,
      "Pass me along",
    );
    expect(firstPassAfter).toMatchObject({
      status: "carried_forward",
      carriedFrom: null,
      carriedTo: {
        handoffId: second.id,
        sequence: 2,
        title: "Night → Day",
      },
    });
    expect(
      findItem(detailOneAfter!.items, "Stays resolved").status,
    ).toBe("resolved");

    const logsBefore = await activityRows(ws.id);
    for (const action of ["acknowledge", "resolve", "reopen"] as const) {
      await expectItemError(
        transitionFor(action, OWNER_ID, staysResolved.id),
        "handoff_not_active",
      );
    }
    await expectItemError(
      reopenItem(OWNER_ID, passMeAlong.id, db),
      "handoff_not_active",
    );
    // A carried copy in the active handoff follows the normal state machine.
    await expectItemError(
      reopenItem(OWNER_ID, carriedCopy.id, db),
      "invalid_transition",
    );
    expect(await itemRow(staysResolved.id)).toEqual(resolved);
    expect(await activityRows(ws.id)).toHaveLength(logsBefore.length);

    // A third handoff extends the chain: each completed copy points forward to
    // the next copy, and the newest copy points back to its origin.
    const third = await createHandoff(
      OWNER_ID,
      ws.id,
      { title: "Day → Night again", items: [{ title: "Another fresh item" }] },
      db,
    );
    const detailThree = await getHandoffDetail(ws.id, third.id, db);
    expect(detailThree).not.toBeNull();
    expect(detailThree!.items.map((item) => item.title).sort()).toEqual(
      ["Another fresh item", "Fresh item", "Pass me along"].sort(),
    );
    const thirdCopy = findItem(detailThree!.items, "Pass me along");
    expect(thirdCopy).toMatchObject({
      status: "open",
      carriedFromItemId: carriedCopy.id,
      carriedFrom: {
        handoffId: second.id,
        sequence: 2,
        title: "Night → Day",
      },
      carriedTo: null,
    });
    expect(findItem(detailThree!.items, "Fresh item")).toMatchObject({
      status: "open",
      carriedFrom: {
        handoffId: second.id,
        sequence: 2,
        title: "Night → Day",
      },
      carriedTo: null,
    });
    expect(findItem(detailThree!.items, "Another fresh item").carriedFrom).toBeNull();

    const detailTwoAfter = await getHandoffDetail(ws.id, second.id, db);
    expect(detailTwoAfter!.status).toBe("completed");
    const secondCopyAfter = findItem(detailTwoAfter!.items, "Pass me along");
    expect(secondCopyAfter).toMatchObject({
      status: "carried_forward",
      carriedFrom: {
        handoffId: first.id,
        sequence: 1,
        title: "Day → Night",
      },
      carriedTo: {
        handoffId: third.id,
        sequence: 3,
        title: "Day → Night again",
      },
    });
    // "Fresh item" was still open when #2 was superseded, so it moved too.
    expect(findItem(detailTwoAfter!.items, "Fresh item")).toMatchObject({
      status: "carried_forward",
      carriedFrom: null,
      carriedTo: {
        handoffId: third.id,
        sequence: 3,
        title: "Day → Night again",
      },
    });

    // The first completed copy still points at handoff #2.
    const detailOneFinal = await getHandoffDetail(ws.id, first.id, db);
    expect(
      findItem(detailOneFinal!.items, "Pass me along").carriedTo,
    ).toEqual({
      handoffId: second.id,
      sequence: 2,
      title: "Night → Day",
    });
  });
});
