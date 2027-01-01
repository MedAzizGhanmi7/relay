import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import * as schema from "@/db/schema";
import { activityLog, membership, user, workspace } from "@/db/schema";
import {
  changeMemberRole,
  createWorkspaceForUser,
  getWorkspaceAccess,
  getWorkspaceMemberCount,
  getWorkspacesForUser,
  removeMember,
  renameWorkspace,
  WorkspaceError,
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

async function expectWorkspaceError(
  promise: Promise<unknown>,
  code: WorkspaceError["code"],
) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(WorkspaceError);
  expect((error as WorkspaceError).code).toBe(code);
  return error as WorkspaceError;
}

async function membershipFor(workspaceId: string, userId: string) {
  const [row] = await db
    .select({ role: membership.role })
    .from(membership)
    .where(
      and(eq(membership.workspaceId, workspaceId), eq(membership.userId, userId)),
    );
  return row ?? null;
}

async function logsFor(workspaceId: string, action: string) {
  return db
    .select()
    .from(activityLog)
    .where(
      and(
        eq(activityLog.workspaceId, workspaceId),
        eq(activityLog.action, action),
      ),
    );
}

describe("renameWorkspace", () => {
  it("lets an owner rename while keeping the slug and logs previous and new names", async () => {
    const created = await createWorkspaceForUser(OWNER_ID, "Old Name Lab", db);

    const renamed = await renameWorkspace(
      OWNER_ID,
      created.id,
      "  New Name Lab  ",
      db,
    );
    expect(renamed.name).toBe("New Name Lab");
    expect(renamed.slug).toBe(created.slug);
    expect(renamed.id).toBe(created.id);

    const [stored] = await db
      .select()
      .from(workspace)
      .where(eq(workspace.id, created.id));
    expect(stored?.name).toBe("New Name Lab");
    expect(stored?.slug).toBe(created.slug);

    const logs = await logsFor(created.id, "workspace.renamed");
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      actorId: OWNER_ID,
      action: "workspace.renamed",
      metadata: { previousName: "Old Name Lab", name: "New Name Lab" },
    });

    // Saving the same name is a no-op and writes no additional audit row.
    const unchanged = await renameWorkspace(
      OWNER_ID,
      created.id,
      "New Name Lab",
      db,
    );
    expect(unchanged.name).toBe("New Name Lab");
    expect(await logsFor(created.id, "workspace.renamed")).toHaveLength(1);
  });

  it("rejects non-owners, outsiders, and invalid names without changing anything", async () => {
    const created = await createWorkspaceForUser(OWNER_ID, "Rename Guard Lab", db);
    await db.insert(membership).values({
      workspaceId: created.id,
      userId: OTHER_ID,
      role: "member",
    });

    await expectWorkspaceError(
      renameWorkspace(OTHER_ID, created.id, "Hijacked Lab", db),
      "not_owner",
    );
    await expectWorkspaceError(
      renameWorkspace("missing-user", created.id, "Hijacked Lab", db),
      "not_owner",
    );
    await expect(
      renameWorkspace(OWNER_ID, created.id, " ", db),
    ).rejects.toThrow();

    const [stored] = await db
      .select()
      .from(workspace)
      .where(eq(workspace.id, created.id));
    expect(stored?.name).toBe("Rename Guard Lab");
    expect(await logsFor(created.id, "workspace.renamed")).toHaveLength(0);
  });
});

describe("owner guard", () => {
  it("refuses to demote or remove the last owner", async () => {
    const created = await createWorkspaceForUser(OWNER_ID, "Last Owner Lab", db);

    await expectWorkspaceError(
      changeMemberRole(OWNER_ID, created.id, OWNER_ID, "member", db),
      "last_owner",
    );
    await expectWorkspaceError(
      removeMember(OWNER_ID, created.id, OWNER_ID, db),
      "last_owner",
    );

    expect(await membershipFor(created.id, OWNER_ID)).toEqual({ role: "owner" });
    expect(await logsFor(created.id, "member.role_changed")).toHaveLength(0);
    expect(await logsFor(created.id, "member.removed")).toHaveLength(0);
  });

  it("keeps at least one owner through promotions, demotions, and removals", async () => {
    const created = await createWorkspaceForUser(OWNER_ID, "Owner Guard Lab", db);
    await db.insert(membership).values({
      workspaceId: created.id,
      userId: OTHER_ID,
      role: "member",
    });

    // Plain members cannot manage roles or remove anyone.
    await expectWorkspaceError(
      changeMemberRole(OTHER_ID, created.id, OWNER_ID, "member", db),
      "not_owner",
    );
    await expectWorkspaceError(
      removeMember(OTHER_ID, created.id, OWNER_ID, db),
      "not_owner",
    );
    await expectWorkspaceError(
      changeMemberRole(OWNER_ID, created.id, "missing-user", "member", db),
      "not_found",
    );

    // Promote a second owner, then that owner demotes the original owner.
    await expect(
      changeMemberRole(OWNER_ID, created.id, OTHER_ID, "owner", db),
    ).resolves.toEqual({ userId: OTHER_ID, role: "owner" });
    await expect(
      changeMemberRole(OTHER_ID, created.id, OWNER_ID, "member", db),
    ).resolves.toEqual({ userId: OWNER_ID, role: "member" });

    const roleLogs = await logsFor(created.id, "member.role_changed");
    expect(roleLogs).toHaveLength(2);
    expect(roleLogs[0]).toMatchObject({
      actorId: OWNER_ID,
      metadata: {
        targetUserId: OTHER_ID,
        targetName: "Sam Rivera",
        previousRole: "member",
        role: "owner",
      },
    });

    // With the original owner demoted, OTHER is the last owner and protected.
    await expectWorkspaceError(
      changeMemberRole(OTHER_ID, created.id, OTHER_ID, "member", db),
      "last_owner",
    );
    await expectWorkspaceError(
      removeMember(OTHER_ID, created.id, OTHER_ID, db),
      "last_owner",
    );
    expect(await membershipFor(created.id, OTHER_ID)).toEqual({ role: "owner" });

    // Promoting the original owner again and removing them is allowed.
    await changeMemberRole(OTHER_ID, created.id, OWNER_ID, "owner", db);
    await removeMember(OTHER_ID, created.id, OWNER_ID, db);
    expect(await membershipFor(created.id, OWNER_ID)).toBeNull();
    expect(await membershipFor(created.id, OTHER_ID)).toEqual({ role: "owner" });

    const removedLogs = await logsFor(created.id, "member.removed");
    expect(removedLogs).toHaveLength(1);
    expect(removedLogs[0]).toMatchObject({
      actorId: OTHER_ID,
      metadata: { targetUserId: OWNER_ID, targetName: "Alex Morgan" },
    });
  });
});
