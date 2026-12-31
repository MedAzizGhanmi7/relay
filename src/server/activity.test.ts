import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import * as schema from "@/db/schema";
import {
  activityLog,
  handoffItem,
  membership,
  user,
} from "@/db/schema";
import { ACTIVITY_ACTIONS } from "@/lib/activity";
import { acknowledgeItem, addItem } from "./handoff-items";
import { createHandoff } from "./handoffs";
import { listActivity } from "./activity";
import { createWorkspaceForUser } from "./workspaces";

let client: PGlite;
let db: Database;

const OWNER_ID = "user-owner";
const MEMBER_ID = "user-member";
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
    { id: OTHER_OWNER_ID, name: "Riley Chen", email: "riley@example.com" },
  ]);
});

afterAll(async () => {
  await client.close();
});

async function setupWorkspace(
  name: string,
  options: { ownerId?: string; withMember?: boolean } = {},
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

async function firstItemId(handoffId: string): Promise<string> {
  const [row] = await db
    .select({ id: handoffItem.id })
    .from(handoffItem)
    .where(eq(handoffItem.handoffId, handoffId))
    .limit(1);
  if (!row) throw new Error("Expected a handoff item");
  return row.id;
}

describe("listActivity", () => {
  it("returns newest-first pages, clamps out-of-range pages, and handles empty workspaces", async () => {
    const ws = await setupWorkspace("Feed Lab");
    // Start slightly ahead of "now" so the explicit rows sort newer than the
    // workspace.created row written during setup.
    const base = Date.now() + 60_000;

    // 6 explicit rows plus the workspace.created row = 7 total.
    await db.insert(activityLog).values(
      Array.from({ length: 6 }, (_, index) => ({
        workspaceId: ws.id,
        actorId: OWNER_ID,
        action: "test.event",
        metadata: { index },
        createdAt: new Date(base + index * 60_000),
      })),
    );

    const page1 = await listActivity(ws.id, { page: 1, pageSize: 3 }, db);
    expect(page1).toMatchObject({
      page: 1,
      pageSize: 3,
      total: 7,
      totalPages: 3,
    });
    expect(page1.items.map((item) => item.metadata.index)).toEqual([
      5, 4, 3,
    ]);
    expect(page1.items.every((item) => item.actorName === "Alex Morgan")).toBe(
      true,
    );

    const page2 = await listActivity(ws.id, { page: 2, pageSize: 3 }, db);
    expect(page2.page).toBe(2);
    expect(page2.items.map((item) => item.metadata.index)).toEqual([
      2, 1, 0,
    ]);

    const page3 = await listActivity(ws.id, { page: 3, pageSize: 3 }, db);
    expect(page3.page).toBe(3);
    expect(page3.items).toHaveLength(1);
    expect(page3.items[0]!.action).toBe(ACTIVITY_ACTIONS.workspaceCreated);

    // A page past the end clamps to the last page instead of showing nothing.
    const pastEnd = await listActivity(ws.id, { page: 99, pageSize: 3 }, db);
    expect(pastEnd.page).toBe(3);
    expect(pastEnd.items.map((item) => item.id)).toEqual(
      page3.items.map((item) => item.id),
    );

    // Nonsense page numbers fall back to page 1.
    for (const badPage of [0, -5, Number.NaN]) {
      const safe = await listActivity(ws.id, { page: badPage, pageSize: 3 }, db);
      expect(safe.page, String(badPage)).toBe(1);
      expect(safe.items.map((item) => item.metadata.index)).toEqual([
        5, 4, 3,
      ]);
    }

    // Page size is clamped to a sane range.
    const huge = await listActivity(ws.id, { page: 1, pageSize: 500 }, db);
    expect(huge.pageSize).toBe(50);
    expect(huge.items).toHaveLength(7);
    const tiny = await listActivity(ws.id, { page: 1, pageSize: 0 }, db);
    expect(tiny.pageSize).toBe(1);
    expect(tiny.totalPages).toBe(7);

    // Defaults.
    const defaults = await listActivity(ws.id, {}, db);
    expect(defaults.page).toBe(1);
    expect(defaults.pageSize).toBe(20);
    expect(defaults.total).toBe(7);

    // An empty workspace has one empty page.
    await db.delete(activityLog).where(eq(activityLog.workspaceId, ws.id));
    const empty = await listActivity(ws.id, { page: 5, pageSize: 10 }, db);
    expect(empty).toEqual({
      items: [],
      handoffs: {},
      page: 1,
      pageSize: 10,
      total: 0,
      totalPages: 1,
    });
  });

  it("keeps rows, actors, and handoff references scoped to one workspace", async () => {
    const wsA = await setupWorkspace("Tenant Feed A");
    const wsB = await setupWorkspace("Tenant Feed B", {
      ownerId: OTHER_OWNER_ID,
      withMember: false,
    });

    const handoffA = await createHandoff(
      OWNER_ID,
      wsA.id,
      { title: "A shift", items: [{ title: "A item" }] },
      db,
    );
    const handoffB = await createHandoff(
      OTHER_OWNER_ID,
      wsB.id,
      { title: "B shift", items: [{ title: "B item" }] },
      db,
    );
    await addItem(OWNER_ID, handoffA.id, { title: "A mid-shift" }, db);
    await addItem(OTHER_OWNER_ID, handoffB.id, { title: "B mid-shift" }, db);

    // A row in workspace A that maliciously points at workspace B's handoff.
    await db.insert(activityLog).values({
      workspaceId: wsA.id,
      actorId: OWNER_ID,
      action: "test.foreign_reference",
      metadata: { toHandoffId: handoffB.id },
    });

    // A row in workspace B that must never show up in workspace A.
    await db.insert(activityLog).values({
      workspaceId: wsB.id,
      actorId: OTHER_OWNER_ID,
      action: "test.b_only",
      metadata: { marker: "B-only" },
    });

    const feedA = await listActivity(wsA.id, { pageSize: 50 }, db);
    const feedB = await listActivity(wsB.id, { pageSize: 50 }, db);

    expect(feedA.total).toBeGreaterThanOrEqual(4);
    expect(
      feedA.items.some((item) => item.action === "test.b_only"),
    ).toBe(false);
    expect(feedA.items.every((item) => item.actorName !== "Riley Chen")).toBe(
      true,
    );
    expect(
      feedA.items.every((item) => item.id !== feedB.items[0]?.id),
    ).toBe(true);

    // Workspace A's referenced-handoff map never resolves workspace B's ids.
    expect(Object.values(feedA.handoffs)).toEqual([
      {
        id: handoffA.id,
        sequence: 1,
        title: "A shift",
        status: "active",
      },
    ]);
    expect(feedA.handoffs[handoffB.id]).toBeUndefined();

    expect(feedB.handoffs).toEqual({
      [handoffB.id]: {
        id: handoffB.id,
        sequence: 1,
        title: "B shift",
        status: "active",
      },
    });
    expect(
      feedB.items.find((item) => item.action === "test.b_only")?.actorName,
    ).toBe("Riley Chen");
  });

  it("joins real mutation events with actors and resolves handoff references", async () => {
    const ws = await setupWorkspace("Story Feed");

    const first = await createHandoff(
      OWNER_ID,
      ws.id,
      {
        title: "Day → Night",
        items: [{ title: "Fridge reading 9°C" }],
      },
      db,
    );
    const firstItem = await firstItemId(first.id);
    await addItem(
      OWNER_ID,
      first.id,
      { title: "Restock napkins", priority: "high" },
      db,
    );
    await acknowledgeItem(MEMBER_ID, firstItem, db);

    const second = await createHandoff(
      MEMBER_ID,
      ws.id,
      { title: "Night → Day", items: [{ title: "Fresh item" }] },
      db,
    );

    // Direct rows for actions covered by other service tests.
    await db.insert(activityLog).values([
      {
        workspaceId: ws.id,
        actorId: OWNER_ID,
        action: ACTIVITY_ACTIONS.memberInvited,
        metadata: { invitationId: "inv-1", role: "member" },
      },
      {
        workspaceId: ws.id,
        actorId: MEMBER_ID,
        action: ACTIVITY_ACTIONS.memberJoined,
        metadata: { invitationId: "inv-1", role: "member" },
      },
      {
        workspaceId: ws.id,
        actorId: null,
        action: ACTIVITY_ACTIONS.itemResolved,
        metadata: { title: "Orphaned actor", handoffId: first.id },
        handoffId: first.id,
      },
    ]);

    const feed = await listActivity(ws.id, { pageSize: 50 }, db);
    const actions = feed.items.map((item) => item.action);
    for (const expected of [
      ACTIVITY_ACTIONS.workspaceCreated,
      ACTIVITY_ACTIONS.handoffCreated,
      ACTIVITY_ACTIONS.itemCreated,
      ACTIVITY_ACTIONS.itemAcknowledged,
      ACTIVITY_ACTIONS.itemCarriedForward,
      ACTIVITY_ACTIONS.handoffCompleted,
      ACTIVITY_ACTIONS.memberInvited,
      ACTIVITY_ACTIONS.memberJoined,
      ACTIVITY_ACTIONS.itemResolved,
    ]) {
      expect(actions, expected).toContain(expected);
    }

    // Newest first by timestamp.
    for (let index = 1; index < feed.items.length; index += 1) {
      expect(
        feed.items[index - 1]!.createdAt.getTime(),
      ).toBeGreaterThanOrEqual(feed.items[index]!.createdAt.getTime());
    }

    // Both handoffs are resolved for links regardless of which row references them.
    expect(feed.handoffs).toEqual({
      [first.id]: {
        id: first.id,
        sequence: 1,
        title: "Day → Night",
        status: "completed",
      },
      [second.id]: {
        id: second.id,
        sequence: 2,
        title: "Night → Day",
        status: "active",
      },
    });

    const invited = feed.items.find(
      (item) => item.action === ACTIVITY_ACTIONS.memberInvited,
    );
    expect(invited).toMatchObject({
      actorName: "Alex Morgan",
      metadata: { invitationId: "inv-1", role: "member" },
    });

    const joined = feed.items.find(
      (item) => item.action === ACTIVITY_ACTIONS.memberJoined,
    );
    expect(joined?.actorName).toBe("Jordan Lee");

    const orphan = feed.items.find(
      (item) => item.metadata.title === "Orphaned actor",
    );
    expect(orphan).toMatchObject({
      actorName: null,
      handoffId: first.id,
      metadata: { title: "Orphaned actor", handoffId: first.id },
    });

    const acknowledged = feed.items.find(
      (item) => item.action === ACTIVITY_ACTIONS.itemAcknowledged,
    );
    expect(acknowledged).toMatchObject({
      actorName: "Jordan Lee",
      handoffId: first.id,
      itemId: firstItem,
      metadata: {
        title: "Fridge reading 9°C",
        handoffId: first.id,
        handoffSequence: 1,
        previousStatus: "open",
      },
    });

    const carriedLogs = feed.items.filter(
      (item) => item.action === ACTIVITY_ACTIONS.itemCarriedForward,
    );
    expect(carriedLogs.map((item) => item.metadata.title).sort()).toEqual([
      "Fridge reading 9°C",
      "Restock napkins",
    ]);
    const carried = carriedLogs.find(
      (item) => item.metadata.title === "Fridge reading 9°C",
    );
    expect(carried).toMatchObject({
      actorName: "Jordan Lee",
      handoffId: second.id,
      metadata: {
        fromHandoffId: first.id,
        toHandoffId: second.id,
        title: "Fridge reading 9°C",
      },
    });

    const createdLogs = feed.items.filter(
      (item) => item.action === ACTIVITY_ACTIONS.handoffCreated,
    );
    expect(createdLogs.map((item) => item.actorName).sort()).toEqual([
      "Alex Morgan",
      "Jordan Lee",
    ]);
    const secondCreated = createdLogs.find(
      (item) => item.handoffId === second.id,
    );
    expect(secondCreated?.metadata).toMatchObject({
      sequence: 2,
      title: "Night → Day",
      itemCount: 1,
      carriedItemCount: 2,
    });
  });
});
