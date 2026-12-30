import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import * as schema from "@/db/schema";
import { activityLog, membership, user, workspace } from "@/db/schema";
import {
  createWorkspaceForUser,
  getWorkspaceAccess,
  getWorkspaceMemberCount,
  getWorkspacesForUser,
} from "./workspaces";

let client: PGlite;
let db: Database;

const OWNER_ID = "user-owner";
const OTHER_ID = "user-other";

beforeAll(async () => {
  client = new PGlite("memory://");
  const pgliteDb = drizzle(client, { schema });
  await migrate(pgliteDb, {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
  db = pgliteDb as unknown as Database;

  await db.insert(user).values([
    {
      id: OWNER_ID,
      name: "Alex Morgan",
      email: "alex@example.com",
    },
    {
      id: OTHER_ID,
      name: "Sam Rivera",
      email: "sam@example.com",
    },
  ]);
});

afterAll(async () => {
  await client.close();
});

describe("createWorkspaceForUser", () => {
  it("creates workspace, owner membership, and audit record in one transaction", async () => {
    const created = await createWorkspaceForUser(
      OWNER_ID,
      "  Bluebird Cafe · Downtown  ",
      db,
    );

    expect(created.name).toBe("Bluebird Cafe · Downtown");
    expect(created.slug).toMatch(/^bluebird-cafe-downtown-[a-z2-9]{6}$/);

    const memberships = await db
      .select()
      .from(membership)
      .where(eq(membership.workspaceId, created.id));
    expect(memberships).toHaveLength(1);
    expect(memberships[0]).toMatchObject({
      userId: OWNER_ID,
      role: "owner",
    });

    const logs = await db
      .select()
      .from(activityLog)
      .where(eq(activityLog.workspaceId, created.id));
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      actorId: OWNER_ID,
      action: "workspace.created",
    });
  });

  it("rolls back the workspace if the transaction fails midway", async () => {
    // A user id that violates the membership FK makes the second insert fail
    // after the workspace row has already been inserted in the transaction.
    await expect(
      createWorkspaceForUser("missing-user", "Ghost Workspace", db),
    ).rejects.toThrow();

    const ghosts = await db
      .select()
      .from(workspace)
      .where(eq(workspace.name, "Ghost Workspace"));
    expect(ghosts).toHaveLength(0);
  });

  it("validates the name and refuses empty input", async () => {
    await expect(
      createWorkspaceForUser(OWNER_ID, " ", db),
    ).rejects.toThrow();
  });
});

describe("workspace access control", () => {
  it("lists workspaces only for their members, oldest first", async () => {
    const first = await createWorkspaceForUser(OWNER_ID, "Alpha Lab", db);
    const second = await createWorkspaceForUser(OWNER_ID, "Beta Lab", db);

    const owned = await getWorkspacesForUser(OWNER_ID, db);
    expect(owned.map((item) => item.id)).toEqual(
      expect.arrayContaining([first.id, second.id]),
    );
    expect(owned.every((item) => item.role === "owner")).toBe(true);

    const timestamps = owned.map((item) => item.createdAt.getTime());
    expect(timestamps).toEqual([...timestamps].sort((a, b) => a - b));

    const others = await getWorkspacesForUser(OTHER_ID, db);
    expect(others).toHaveLength(0);
  });

  it("returns access for members and null for everyone else", async () => {
    const created = await createWorkspaceForUser(OWNER_ID, "Gamma Lab", db);

    const access = await getWorkspaceAccess(OWNER_ID, created.slug, db);
    expect(access).not.toBeNull();
    expect(access?.workspace.id).toBe(created.id);
    expect(access?.role).toBe("owner");

    // Non-members get null — identical to a workspace that does not exist.
    await expect(getWorkspaceAccess(OTHER_ID, created.slug, db)).resolves.toBeNull();
    await expect(
      getWorkspaceAccess(OWNER_ID, "does-not-exist", db),
    ).resolves.toBeNull();
  });

  it("counts members for a workspace", async () => {
    const created = await createWorkspaceForUser(OWNER_ID, "Delta Lab", db);
    expect(await getWorkspaceMemberCount(created.id, db)).toBe(1);

    await db.insert(membership).values({
      workspaceId: created.id,
      userId: OTHER_ID,
      role: "member",
    });
    expect(await getWorkspaceMemberCount(created.id, db)).toBe(2);
  });
});
