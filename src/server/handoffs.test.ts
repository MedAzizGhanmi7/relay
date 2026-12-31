import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
  createHandoff,
  getActiveHandoff,
  getHandoffDetail,
  HandoffError,
  listHandoffs,
} from "./handoffs";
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

async function setupWorkspace(name: string) {
  const created = await createWorkspaceForUser(OWNER_ID, name, db);
  await db.insert(membership).values({
    workspaceId: created.id,
    userId: MEMBER_ID,
    role: "member",
  });
  return created;
}

async function handoffRows(workspaceId: string) {
  return db
    .select()
    .from(handoff)
    .where(eq(handoff.workspaceId, workspaceId))
    .orderBy(asc(handoff.sequence));
}

async function itemRows(handoffId: string) {
  return db
    .select()
    .from(handoffItem)
    .where(eq(handoffItem.handoffId, handoffId))
    .orderBy(asc(handoffItem.createdAt), asc(handoffItem.id));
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

async function expectHandoffError(
  promise: Promise<unknown>,
  code: HandoffError["code"],
) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(HandoffError);
  expect((error as HandoffError).code).toBe(code);
  return error as HandoffError;
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current; depth += 1) {
    if (typeof current !== "object") break;
    const record = current as { code?: unknown; cause?: unknown };
    if (record.code === "23505") return true;
    current = record.cause;
  }
  return false;
}

describe("createHandoff", () => {
  it("creates the first handoff as active with open items and an audit record", async () => {
    const ws = await setupWorkspace("First Handoff Lab");
    const dueAt = new Date("2026-12-31T22:00:00.000Z");

    const created = await createHandoff(
      MEMBER_ID,
      ws.id,
      {
        title: "  Evening → Morning  ",
        summary: "  Busy night  ",
        items: [
          {
            title: "  Fridge reading 9°C  ",
            details: "  Check again before close  ",
            priority: "urgent",
            ownerId: OWNER_ID,
            dueAt,
          },
          {
            title: "Delivery short two trays",
            priority: "medium",
          },
        ],
      },
      db,
    );

    expect(created.sequence).toBe(1);
    expect(created.status).toBe("active");
    expect(created.title).toBe("Evening → Morning");
    expect(created.summary).toBe("Busy night");
    expect(created.createdByName).toBe("Jordan Lee");
    expect(created.counts).toMatchObject({
      open: 2,
      acknowledged: 0,
      resolved: 0,
      carriedForward: 0,
      total: 2,
    });

    const handoffs = await handoffRows(ws.id);
    expect(handoffs).toHaveLength(1);
    const first = handoffs[0]!;
    expect(first.id).toBe(created.id);
    expect(first.sequence).toBe(1);
    expect(first.shiftLabel).toBe("Evening → Morning");
    expect(first.summary).toBe("Busy night");
    expect(first.status).toBe("active");
    expect(first.createdById).toBe(MEMBER_ID);
    expect(first.completedAt).toBeNull();
    expect(first.completedById).toBeNull();

    const items = await itemRows(first.id);
    expect(items).toHaveLength(2);
    const fridge = findItem(items, "Fridge reading 9°C");
    expect(fridge.details).toBe("Check again before close");
    expect(fridge.priority).toBe("urgent");
    expect(fridge.status).toBe("open");
    expect(fridge.ownerId).toBe(OWNER_ID);
    expect(fridge.dueAt?.toISOString()).toBe(dueAt.toISOString());
    expect(fridge.carriedFromItemId).toBeNull();
    expect(fridge.acknowledgedById).toBeNull();
    expect(fridge.acknowledgedAt).toBeNull();
    expect(fridge.resolvedById).toBeNull();
    expect(fridge.resolvedAt).toBeNull();
    expect(fridge.createdById).toBe(MEMBER_ID);

    const trays = findItem(items, "Delivery short two trays");
    expect(trays.details).toBeNull();
    expect(trays.priority).toBe("medium");
    expect(trays.status).toBe("open");
    expect(trays.ownerId).toBeNull();
    expect(trays.dueAt).toBeNull();

    // Form entry order is preserved.
    expect(items.map((item) => item.title)).toEqual([
      "Fridge reading 9°C",
      "Delivery short two trays",
    ]);

    const activity = await activityRows(ws.id);
    const createdLogs = activity.filter(
      (row) => row.action === ACTIVITY_ACTIONS.handoffCreated,
    );
    expect(createdLogs).toHaveLength(1);
    expect(createdLogs[0]).toMatchObject({
      actorId: MEMBER_ID,
      handoffId: first.id,
      metadata: {
        sequence: 1,
        title: "Evening → Morning",
        itemCount: 2,
        carriedItemCount: 0,
        supersededHandoffId: null,
      },
    });
    expect(
      activity.filter((row) => row.action === ACTIVITY_ACTIONS.handoffCompleted),
    ).toHaveLength(0);
    expect(
      activity.filter(
        (row) => row.action === ACTIVITY_ACTIONS.itemCarriedForward,
      ),
    ).toHaveLength(0);
  });

  it("rejects non-members and owners from another workspace without writing rows", async () => {
    const ws = await setupWorkspace("Tenant Gate Lab");

    await expectHandoffError(
      createHandoff(
        OUTSIDER_ID,
        ws.id,
        { title: "Intruder", items: [{ title: "Should not exist" }] },
        db,
      ),
      "not_member",
    );

    await expectHandoffError(
      createHandoff(
        OWNER_ID,
        ws.id,
        {
          title: "Foreign owner",
          items: [{ title: "Owned elsewhere", ownerId: OTHER_OWNER_ID }],
        },
        db,
      ),
      "invalid_owner",
    );

    expect(await handoffRows(ws.id)).toHaveLength(0);
    const rows = await activityRows(ws.id);
    // Only workspace.created from setup.
    expect(rows.map((row) => row.action)).toEqual([
      ACTIVITY_ACTIONS.workspaceCreated,
    ]);
  });

  it("supersedes the active handoff, carries open and acknowledged items forward, and leaves resolved items behind", async () => {
    const ws = await setupWorkspace("Carry Lab");
    const dueAt = new Date("2027-01-02T09:30:00.000Z");

    const first = await createHandoff(
      OWNER_ID,
      ws.id,
      {
        title: "Day → Night",
        summary: "First shift",
        items: [
          {
            title: "Open item",
            details: "Still open",
            priority: "high",
            ownerId: MEMBER_ID,
            dueAt,
          },
          {
            title: "Acknowledged item",
            priority: "urgent",
            ownerId: OWNER_ID,
          },
          {
            title: "Resolved item",
            details: "Done already",
            priority: "low",
          },
        ],
      },
      db,
    );

    const firstItems = await itemRows(first.id);
    const openSource = findItem(firstItems, "Open item");
    const ackSource = findItem(firstItems, "Acknowledged item");
    const resolvedSource = findItem(firstItems, "Resolved item");

    // Simulate Day 4 actions directly: one acknowledged, one resolved.
    const ackAt = new Date("2026-12-31T18:00:00.000Z");
    const resolvedAt = new Date("2026-12-31T19:15:00.000Z");
    await db
      .update(handoffItem)
      .set({
        status: "acknowledged",
        acknowledgedById: MEMBER_ID,
        acknowledgedAt: ackAt,
      })
      .where(eq(handoffItem.id, ackSource.id));
    await db
      .update(handoffItem)
      .set({
        status: "resolved",
        resolvedById: MEMBER_ID,
        resolvedAt,
      })
      .where(eq(handoffItem.id, resolvedSource.id));

    const second = await createHandoff(
      MEMBER_ID,
      ws.id,
      {
        title: "Night → Day",
        summary: "Second shift",
        items: [{ title: "Fresh item", priority: "medium" }],
      },
      db,
    );

    expect(second.sequence).toBe(2);
    expect(second.status).toBe("active");
    expect(second.counts).toMatchObject({
      open: 3,
      acknowledged: 0,
      resolved: 0,
      carriedForward: 0,
      total: 3,
    });

    const handoffs = await handoffRows(ws.id);
    expect(handoffs.map((row) => row.status)).toEqual([
      "completed",
      "active",
    ]);
    const oldHandoff = handoffs[0]!;
    expect(oldHandoff.id).toBe(first.id);
    expect(oldHandoff.completedById).toBe(MEMBER_ID);
    expect(oldHandoff.completedAt).toBeInstanceOf(Date);

    // Old handoff: open + acknowledged became carried_forward; resolved stayed.
    const oldItems = await itemRows(first.id);
    expect(findItem(oldItems, "Open item").status).toBe("carried_forward");
    expect(findItem(oldItems, "Acknowledged item").status).toBe(
      "carried_forward",
    );
    const stillResolved = findItem(oldItems, "Resolved item");
    expect(stillResolved.status).toBe("resolved");
    expect(stillResolved.resolvedById).toBe(MEMBER_ID);
    expect(stillResolved.resolvedAt?.toISOString()).toBe(
      resolvedAt.toISOString(),
    );

    // New handoff: one fresh item plus open copies of the two unresolved ones.
    const newItems = await itemRows(second.id);
    expect(newItems).toHaveLength(3);
    expect(newItems.map((item) => item.title)).toEqual([
      "Open item",
      "Acknowledged item",
      "Fresh item",
    ]);

    const openCopy = findItem(newItems, "Open item");
    expect(openCopy.id).not.toBe(openSource.id);
    expect(openCopy.status).toBe("open");
    expect(openCopy.carriedFromItemId).toBe(openSource.id);
    expect(openCopy.details).toBe("Still open");
    expect(openCopy.priority).toBe("high");
    expect(openCopy.ownerId).toBe(MEMBER_ID);
    expect(openCopy.dueAt?.toISOString()).toBe(dueAt.toISOString());
    expect(openCopy.acknowledgedById).toBeNull();
    expect(openCopy.acknowledgedAt).toBeNull();
    expect(openCopy.resolvedById).toBeNull();
    expect(openCopy.resolvedAt).toBeNull();
    expect(openCopy.createdById).toBe(MEMBER_ID);

    const ackCopy = findItem(newItems, "Acknowledged item");
    expect(ackCopy.status).toBe("open");
    expect(ackCopy.carriedFromItemId).toBe(ackSource.id);
    expect(ackCopy.priority).toBe("urgent");
    expect(ackCopy.ownerId).toBe(OWNER_ID);
    // Acknowledgement does not transfer across shifts.
    expect(ackCopy.acknowledgedById).toBeNull();
    expect(ackCopy.acknowledgedAt).toBeNull();

    const fresh = findItem(newItems, "Fresh item");
    expect(fresh.status).toBe("open");
    expect(fresh.carriedFromItemId).toBeNull();
    expect(fresh.createdById).toBe(MEMBER_ID);

    // Activity: both handoffs created, completion of the outgoing one, two carries.
    const activity = await activityRows(ws.id);
    const createdLogs = activity.filter(
      (row) => row.action === ACTIVITY_ACTIONS.handoffCreated,
    );
    expect(createdLogs).toHaveLength(2);
    const secondLog = createdLogs.find((row) => row.handoffId === second.id);
    expect(secondLog?.metadata).toMatchObject({
      sequence: 2,
      itemCount: 1,
      carriedItemCount: 2,
      supersededHandoffId: first.id,
    });

    const completedLogs = activity.filter(
      (row) => row.action === ACTIVITY_ACTIONS.handoffCompleted,
    );
    expect(completedLogs).toHaveLength(1);
    expect(completedLogs[0]).toMatchObject({
      actorId: MEMBER_ID,
      handoffId: first.id,
      metadata: { supersededByHandoffId: second.id, carriedItemCount: 2 },
    });

    const carryLogs = activity.filter(
      (row) => row.action === ACTIVITY_ACTIONS.itemCarriedForward,
    );
    expect(carryLogs).toHaveLength(2);
    const openCarryLog = carryLogs.find(
      (row) => row.itemId === openCopy.id,
    );
    expect(openCarryLog).toMatchObject({
      actorId: MEMBER_ID,
      handoffId: second.id,
      itemId: openCopy.id,
      metadata: {
        fromHandoffId: first.id,
        fromItemId: openSource.id,
        toHandoffId: second.id,
        toItemId: openCopy.id,
        title: "Open item",
      },
    });
    expect(
      carryLogs.find((row) => row.itemId === ackCopy.id)?.metadata,
    ).toMatchObject({
      fromHandoffId: first.id,
      fromItemId: ackSource.id,
      toHandoffId: second.id,
      toItemId: ackCopy.id,
      title: "Acknowledged item",
    });
  });

  it("completes the outgoing handoff without carrying anything when every item is resolved", async () => {
    const ws = await setupWorkspace("All Resolved Lab");
    const first = await createHandoff(
      OWNER_ID,
      ws.id,
      { title: "Handoff A", items: [{ title: "Finished task" }] },
      db,
    );
    const [firstItem] = await itemRows(first.id);
    await db
      .update(handoffItem)
      .set({ status: "resolved", resolvedById: OWNER_ID, resolvedAt: new Date() })
      .where(eq(handoffItem.id, firstItem!.id));

    const second = await createHandoff(
      OWNER_ID,
      ws.id,
      { title: "Handoff B", items: [{ title: "Next task" }] },
      db,
    );

    const handoffs = await handoffRows(ws.id);
    expect(handoffs.map((row) => row.status)).toEqual([
      "completed",
      "active",
    ]);
    expect(findItem(await itemRows(first.id), "Finished task").status).toBe(
      "resolved",
    );

    const secondItems = await itemRows(second.id);
    expect(secondItems).toHaveLength(1);
    expect(secondItems[0]!.title).toBe("Next task");
    expect(secondItems[0]!.carriedFromItemId).toBeNull();

    const activity = await activityRows(ws.id);
    expect(
      activity.filter(
        (row) => row.action === ACTIVITY_ACTIONS.itemCarriedForward,
      ),
    ).toHaveLength(0);
    const completed = activity.filter(
      (row) => row.action === ACTIVITY_ACTIONS.handoffCompleted,
    );
    expect(completed).toHaveLength(1);
    expect(completed[0]!.metadata).toMatchObject({
      supersededByHandoffId: second.id,
      carriedItemCount: 0,
    });
  });

  it("handles a double supersession A → B → C with a navigable carried-from chain", async () => {
    const ws = await setupWorkspace("Chain Lab");

    const a = await createHandoff(
      OWNER_ID,
      ws.id,
      {
        title: "Handoff A",
        items: [
          { title: "A open", priority: "high" },
          { title: "A resolved", priority: "low" },
        ],
      },
      db,
    );
    const aItems = await itemRows(a.id);
    const aOpen = findItem(aItems, "A open");
    const aResolved = findItem(aItems, "A resolved");
    await db
      .update(handoffItem)
      .set({ status: "resolved", resolvedById: OWNER_ID, resolvedAt: new Date() })
      .where(eq(handoffItem.id, aResolved.id));

    const b = await createHandoff(
      MEMBER_ID,
      ws.id,
      { title: "Handoff B", items: [{ title: "B new" }] },
      db,
    );
    const bItems = await itemRows(b.id);
    const bCarried = findItem(bItems, "A open");
    const bNew = findItem(bItems, "B new");
    expect(bCarried.carriedFromItemId).toBe(aOpen.id);

    // B's carried copy is acknowledged; B's own item is resolved.
    await db
      .update(handoffItem)
      .set({
        status: "acknowledged",
        acknowledgedById: MEMBER_ID,
        acknowledgedAt: new Date(),
      })
      .where(eq(handoffItem.id, bCarried.id));
    await db
      .update(handoffItem)
      .set({ status: "resolved", resolvedById: OWNER_ID, resolvedAt: new Date() })
      .where(eq(handoffItem.id, bNew.id));

    const c = await createHandoff(
      OWNER_ID,
      ws.id,
      { title: "Handoff C", items: [{ title: "C new" }] },
      db,
    );

    expect([a.sequence, b.sequence, c.sequence]).toEqual([1, 2, 3]);
    const handoffs = await handoffRows(ws.id);
    expect(handoffs.map((row) => row.status)).toEqual([
      "completed",
      "completed",
      "active",
    ]);

    // A is untouched by the second supersession.
    const aAfter = await itemRows(a.id);
    expect(findItem(aAfter, "A open").status).toBe("carried_forward");
    expect(findItem(aAfter, "A resolved").status).toBe("resolved");

    // B: acknowledged copy carried again; resolved own item stays.
    const bAfter = await itemRows(b.id);
    expect(findItem(bAfter, "A open").status).toBe("carried_forward");
    expect(findItem(bAfter, "B new").status).toBe("resolved");

    // C: one carried copy chained to B's copy, plus its own new item.
    const cItems = await itemRows(c.id);
    expect(cItems.map((item) => item.title)).toEqual(["A open", "C new"]);
    const cCarried = findItem(cItems, "A open");
    expect(cCarried.status).toBe("open");
    expect(cCarried.carriedFromItemId).toBe(bCarried.id);
    expect(cCarried.acknowledgedAt).toBeNull();
    expect(cCarried.acknowledgedById).toBeNull();
    expect(cCarried.priority).toBe("high");
    expect(findItem(cItems, "C new").carriedFromItemId).toBeNull();

    // Chain: C copy → B copy → A original.
    const [bOriginal] = await db
      .select({ carriedFromItemId: handoffItem.carriedFromItemId })
      .from(handoffItem)
      .where(eq(handoffItem.id, cCarried.carriedFromItemId!));
    expect(bOriginal?.carriedFromItemId).toBe(aOpen.id);

    const activity = await activityRows(ws.id);
    expect(
      activity.filter((row) => row.action === ACTIVITY_ACTIONS.handoffCreated),
    ).toHaveLength(3);
    expect(
      activity.filter(
        (row) => row.action === ACTIVITY_ACTIONS.handoffCompleted,
      ),
    ).toHaveLength(2);
    expect(
      activity.filter(
        (row) => row.action === ACTIVITY_ACTIONS.itemCarriedForward,
      ),
    ).toHaveLength(2);
  });

  it("keeps the one-active-per-workspace index as a backstop and maps unique violations to a friendly conflict error", async () => {
    const ws = await setupWorkspace("Unique Active Lab");
    await createHandoff(
      OWNER_ID,
      ws.id,
      { title: "Only active", items: [{ title: "Item one" }] },
      db,
    );

    let directError: unknown;
    try {
      await db.insert(handoff).values({
        workspaceId: ws.id,
        sequence: 99,
        shiftLabel: "Illegal second active",
        status: "active",
        createdById: OWNER_ID,
      });
    } catch (error) {
      directError = error;
    }
    expect(isUniqueViolation(directError)).toBe(true);

    const activeRows = await db
      .select({ id: handoff.id })
      .from(handoff)
      .where(
        and(eq(handoff.workspaceId, ws.id), eq(handoff.status, "active")),
      );
    expect(activeRows).toHaveLength(1);

    // A concurrent create that loses the race surfaces as HandoffError("conflict").
    const conflictDb = {
      transaction: async () => {
        const dbError = Object.assign(
          new Error(
            'duplicate key value violates unique constraint "handoff_one_active_per_workspace"',
          ),
          { code: "23505" },
        );
        const wrapped = new Error("Failed query: insert into handoff ...");
        (wrapped as Error & { cause?: unknown }).cause = dbError;
        throw wrapped;
      },
    } as unknown as Database;

    await expectHandoffError(
      createHandoff(
        OWNER_ID,
        ws.id,
        { title: "Concurrent attempt", items: [{ title: "Race item" }] },
        conflictDb,
      ),
      "conflict",
    );

    // Non-unique database failures are not disguised as a conflict.
    const failingDb = {
      transaction: async () => {
        throw new Error("connection lost");
      },
    } as unknown as Database;
    await expect(
      createHandoff(
        OWNER_ID,
        ws.id,
        { title: "Broken attempt", items: [{ title: "Broken item" }] },
        failingDb,
      ),
    ).rejects.toThrow("connection lost");
  });
});

describe("handoff queries", () => {
  it("returns the active handoff counts, lists active first then completed, and scopes detail to the workspace", async () => {
    const ws = await setupWorkspace("Query Lab");
    const otherWs = await setupWorkspace("Other Query Lab");

    expect(await getActiveHandoff(ws.id, db)).toBeNull();
    expect(await listHandoffs(ws.id, db)).toEqual([]);

    const a = await createHandoff(
      OWNER_ID,
      ws.id,
      {
        title: "Handoff A",
        summary: "Alpha",
        items: [
          { title: "Owned item", ownerId: MEMBER_ID, priority: "urgent" },
          { title: "Unowned item" },
        ],
      },
      db,
    );
    const b = await createHandoff(
      MEMBER_ID,
      ws.id,
      { title: "Handoff B", items: [{ title: "B own item" }] },
      db,
    );
    const c = await createHandoff(
      OWNER_ID,
      ws.id,
      { title: "Handoff C", items: [{ title: "C own item" }] },
      db,
    );

    const active = await getActiveHandoff(ws.id, db);
    expect(active).not.toBeNull();
    expect(active).toMatchObject({
      id: c.id,
      sequence: 3,
      title: "Handoff C",
      status: "active",
      createdByName: "Alex Morgan",
    });
    expect(active!.counts).toMatchObject({
      open: 4,
      acknowledged: 0,
      resolved: 0,
      carriedForward: 0,
      total: 4,
    });

    const list = await listHandoffs(ws.id, db);
    expect(list.map((row) => row.id)).toEqual([c.id, b.id, a.id]);
    expect(list.map((row) => row.status)).toEqual([
      "active",
      "completed",
      "completed",
    ]);
    expect(list[0]!.createdByName).toBe("Alex Morgan");
    expect(list[0]!.counts).toMatchObject({ open: 4, total: 4 });
    expect(list[1]!.createdByName).toBe("Jordan Lee");
    expect(list[1]!.counts).toMatchObject({ carriedForward: 3, total: 3 });
    expect(list[2]!.createdByName).toBe("Alex Morgan");
    expect(list[2]!.counts).toMatchObject({ carriedForward: 2, total: 2 });
    expect(list[2]!.completedAt).toBeInstanceOf(Date);

    // Detail for B: all three items were carried onward, owner names resolve.
    const detailB = await getHandoffDetail(ws.id, b.id, db);
    expect(detailB).not.toBeNull();
    expect(detailB!.title).toBe("Handoff B");
    expect(detailB!.status).toBe("completed");
    expect(detailB!.counts).toMatchObject({ carriedForward: 3, total: 3 });
    expect(detailB!.items).toHaveLength(3);
    expect(detailB!.items.every((item) => item.status === "carried_forward")).toBe(
      true,
    );
    expect(
      detailB!.items.filter((item) => item.carriedFromItemId !== null),
    ).toHaveLength(2);
    expect(findItem(detailB!.items, "B own item").carriedFromItemId).toBeNull();

    const detailA = await getHandoffDetail(ws.id, a.id, db);
    expect(detailA).not.toBeNull();
    expect(detailA!.items.map((item) => item.title)).toEqual([
      "Owned item",
      "Unowned item",
    ]);
    const owned = findItem(detailA!.items, "Owned item");
    expect(owned.ownerId).toBe(MEMBER_ID);
    expect(owned.ownerName).toBe("Jordan Lee");
    expect(owned.priority).toBe("urgent");
    expect(owned.carriedFromItemId).toBeNull();
    expect(findItem(detailA!.items, "Unowned item").ownerName).toBeNull();

    // Detail for C: three carried copies + one new item.
    const detailC = await getHandoffDetail(ws.id, c.id, db);
    expect(detailC!.items).toHaveLength(4);
    expect(
      detailC!.items.filter((item) => item.carriedFromItemId !== null),
    ).toHaveLength(3);
    expect(detailC!.counts.open).toBe(4);

    // Tenant scoping and malformed ids.
    expect(await getHandoffDetail(otherWs.id, c.id, db)).toBeNull();
    expect(await getHandoffDetail(ws.id, "not-a-uuid", db)).toBeNull();
    expect(
      await getHandoffDetail(ws.id, "00000000-0000-4000-8000-000000000000", db),
    ).toBeNull();
  });
});
