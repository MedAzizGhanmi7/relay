import { createHash } from "node:crypto";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import * as schema from "@/db/schema";
import { activityLog, invitation, membership, user } from "@/db/schema";
import {
  acceptInvite,
  createInvite,
  getInviteByToken,
  hashInviteToken,
  InviteError,
  INVITE_TTL_DAYS,
  listPendingInvites,
  listWorkspaceMembers,
  revokeInvite,
  rotateInvite,
} from "./invites";
import { createWorkspaceForUser } from "./workspaces";

let client: PGlite;
let db: Database;

const OWNER_ID = "user-owner";
const MEMBER_ID = "user-member";
const OUTSIDER_ID = "user-outsider";
const OTHER_OWNER_ID = "user-other-owner";
const LATE_ID = "user-late";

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
    { id: LATE_ID, name: "Taylor Kim", email: "taylor@example.com" },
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

async function membershipFor(workspaceId: string, userId: string) {
  const [row] = await db
    .select({ role: membership.role })
    .from(membership)
    .where(
      and(eq(membership.workspaceId, workspaceId), eq(membership.userId, userId)),
    );
  return row ?? null;
}

async function expectInviteError(
  promise: Promise<unknown>,
  code: InviteError["code"],
) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(InviteError);
  expect((error as InviteError).code).toBe(code);
  return error as InviteError;
}

describe("createInvite", () => {
  it("lets an owner create an invite and stores only the SHA-256 hash", async () => {
    const created = await setupWorkspace("Hash Lab");
    const before = Date.now();
    const invite = await createInvite(
      OWNER_ID,
      created.id,
      { role: "member" },
      db,
    );
    const after = Date.now();

    // 32 random bytes encoded as base64url.
    expect(invite.role).toBe("member");
    expect(Buffer.from(invite.token, "base64url")).toHaveLength(32);
    expect(invite.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    // 7-day expiry.
    const ttlMs = INVITE_TTL_DAYS * 24 * 60 * 60 * 1000;
    expect(invite.expiresAt.getTime()).toBeGreaterThanOrEqual(before + ttlMs);
    expect(invite.expiresAt.getTime()).toBeLessThanOrEqual(after + ttlMs);

    const [row] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, invite.id));

    expect(row).toBeDefined();
    expect(row?.tokenHash).toBe(
      createHash("sha256").update(invite.token).digest("hex"),
    );
    expect(row?.tokenHash).toBe(hashInviteToken(invite.token));
    expect(row?.tokenHash).not.toBe(invite.token);
    expect(JSON.stringify(row)).not.toContain(invite.token);
    expect(row?.email).toBeNull();
    expect(row?.role).toBe("member");
    expect(row?.invitedById).toBe(OWNER_ID);
    expect(row?.expiresAt.getTime()).toBe(invite.expiresAt.getTime());
    expect(row?.acceptedAt).toBeNull();
    expect(row?.acceptedById).toBeNull();

    const logs = await db
      .select()
      .from(activityLog)
      .where(
        and(
          eq(activityLog.workspaceId, created.id),
          eq(activityLog.action, "member.invited"),
        ),
      );
    expect(logs).toHaveLength(1);
    expect(logs[0]?.actorId).toBe(OWNER_ID);
    expect(logs[0]?.metadata).toMatchObject({
      invitationId: invite.id,
      role: "member",
    });
    expect(JSON.stringify(logs[0]?.metadata)).not.toContain(invite.token);
  });

  it("supports owner-role invites and defaults to member", async () => {
    const created = await setupWorkspace("Role Lab");

    const ownerInvite = await createInvite(
      OWNER_ID,
      created.id,
      { role: "owner" },
      db,
    );
    expect(ownerInvite.role).toBe("owner");

    const defaultInvite = await createInvite(OWNER_ID, created.id, {}, db);
    expect(defaultInvite.role).toBe("member");

    const rows = await db
      .select({ id: invitation.id, role: invitation.role })
      .from(invitation)
      .where(eq(invitation.workspaceId, created.id));
    expect(rows).toEqual(
      expect.arrayContaining([
        { id: ownerInvite.id, role: "owner" },
        { id: defaultInvite.id, role: "member" },
      ]),
    );
  });

  it("rejects invites from non-owners and outsiders without writing rows", async () => {
    const created = await setupWorkspace("Non Owner Lab");

    await expectInviteError(
      createInvite(MEMBER_ID, created.id, {}, db),
      "not_owner",
    );
    await expectInviteError(
      createInvite(OUTSIDER_ID, created.id, {}, db),
      "not_owner",
    );
    await expectInviteError(
      createInvite(OWNER_ID, "00000000-0000-0000-0000-000000000000", {}, db),
      "not_owner",
    );

    const rows = await db
      .select({ id: invitation.id })
      .from(invitation)
      .where(eq(invitation.workspaceId, created.id));
    expect(rows).toHaveLength(0);
  });

  it("rejects an invalid role", async () => {
    const created = await setupWorkspace("Bad Role Lab");
    await expect(
      createInvite(
        OWNER_ID,
        created.id,
        { role: "admin" as unknown as "member" },
        db,
      ),
    ).rejects.toThrow();
  });
});

describe("getInviteByToken", () => {
  it("returns workspace and inviter details for pending, accepted, and expired invites", async () => {
    const created = await setupWorkspace("Lookup Lab");
    const invite = await createInvite(
      OWNER_ID,
      created.id,
      { role: "member" },
      db,
    );

    const pending = await getInviteByToken(invite.token, db);
    expect(pending).toMatchObject({
      id: invite.id,
      role: "member",
      status: "pending",
      acceptedAt: null,
      inviterName: "Alex Morgan",
      workspace: {
        id: created.id,
        name: "Lookup Lab",
        slug: created.slug,
      },
    });

    await acceptInvite(OUTSIDER_ID, invite.token, db);
    const accepted = await getInviteByToken(invite.token, db);
    expect(accepted?.status).toBe("accepted");
    expect(accepted?.acceptedAt).toBeInstanceOf(Date);

    const expiredInvite = await createInvite(OWNER_ID, created.id, {}, db);
    await db
      .update(invitation)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(invitation.id, expiredInvite.id));
    const expired = await getInviteByToken(expiredInvite.token, db);
    expect(expired?.status).toBe("expired");
    expect(expired?.acceptedAt).toBeNull();
    expect(expired!.expiresAt.getTime()).toBeLessThan(Date.now());
  });

  it("returns null for unknown or oversized tokens", async () => {
    await expect(getInviteByToken("not-a-real-token", db)).resolves.toBeNull();
    await expect(getInviteByToken("", db)).resolves.toBeNull();
    await expect(getInviteByToken("x".repeat(201), db)).resolves.toBeNull();
  });
});

describe("acceptInvite", () => {
  it("adds the membership, marks the invite accepted, and logs member.joined", async () => {
    const created = await setupWorkspace("Accept Lab");
    const invite = await createInvite(
      OWNER_ID,
      created.id,
      { role: "member" },
      db,
    );

    const accepted = await acceptInvite(OUTSIDER_ID, invite.token, db);
    expect(accepted).toEqual({
      workspace: {
        id: created.id,
        name: "Accept Lab",
        slug: created.slug,
      },
      role: "member",
    });

    expect(await membershipFor(created.id, OUTSIDER_ID)).toEqual({
      role: "member",
    });

    const [inviteRow] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, invite.id));
    expect(inviteRow?.acceptedAt).toBeInstanceOf(Date);
    expect(inviteRow?.acceptedById).toBe(OUTSIDER_ID);

    const joinedLogs = await db
      .select()
      .from(activityLog)
      .where(
        and(
          eq(activityLog.workspaceId, created.id),
          eq(activityLog.action, "member.joined"),
        ),
      );
    expect(joinedLogs).toHaveLength(1);
    expect(joinedLogs[0]?.actorId).toBe(OUTSIDER_ID);
    expect(joinedLogs[0]?.metadata).toMatchObject({
      invitationId: invite.id,
      role: "member",
    });

    const members = await listWorkspaceMembers(created.id, db);
    expect(members.map((member) => [member.name, member.role])).toEqual([
      ["Alex Morgan", "owner"],
      ["Jordan Lee", "member"],
      ["Sam Rivera", "member"],
    ]);
    expect(members.every((member) => member.joinedAt instanceof Date)).toBe(
      true,
    );
  });

  it("rejects reusing an accepted invite and writes nothing", async () => {
    const created = await setupWorkspace("Reuse Lab");
    const invite = await createInvite(OWNER_ID, created.id, {}, db);
    await acceptInvite(OUTSIDER_ID, invite.token, db);

    await expectInviteError(
      acceptInvite(LATE_ID, invite.token, db),
      "accepted",
    );

    expect(await membershipFor(created.id, LATE_ID)).toBeNull();
    const joinedLogs = await db
      .select()
      .from(activityLog)
      .where(
        and(
          eq(activityLog.workspaceId, created.id),
          eq(activityLog.action, "member.joined"),
        ),
      );
    expect(joinedLogs).toHaveLength(1);
  });

  it("rejects expired invites without creating a membership", async () => {
    const created = await setupWorkspace("Expiry Lab");
    const invite = await createInvite(OWNER_ID, created.id, {}, db);
    await db
      .update(invitation)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invitation.id, invite.id));

    await expectInviteError(
      acceptInvite(OUTSIDER_ID, invite.token, db),
      "expired",
    );

    expect(await membershipFor(created.id, OUTSIDER_ID)).toBeNull();
    const [inviteRow] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, invite.id));
    expect(inviteRow?.acceptedAt).toBeNull();
    expect(inviteRow?.acceptedById).toBeNull();
  });

  it("rejects an existing member without consuming the invite", async () => {
    const created = await setupWorkspace("Already Member Lab");
    const invite = await createInvite(OWNER_ID, created.id, {}, db);

    const error = await expectInviteError(
      acceptInvite(MEMBER_ID, invite.token, db),
      "already_member",
    );
    expect(error.workspaceSlug).toBe(created.slug);
    expect(error.message).toContain("Already Member Lab");

    const [inviteRow] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, invite.id));
    expect(inviteRow?.acceptedAt).toBeNull();
    expect(inviteRow?.acceptedById).toBeNull();

    const memberships = await db
      .select()
      .from(membership)
      .where(eq(membership.workspaceId, created.id));
    expect(memberships).toHaveLength(2);

    // The token is still usable by someone who is not a member yet.
    await expect(
      acceptInvite(OUTSIDER_ID, invite.token, db),
    ).resolves.toMatchObject({ role: "member" });
  });

  it("rejects unknown tokens as invalid", async () => {
    await expectInviteError(
      acceptInvite(OUTSIDER_ID, "definitely-not-a-token", db),
      "invalid",
    );
    await expectInviteError(acceptInvite(OUTSIDER_ID, "", db), "invalid");
  });

  it("uses the invitation role only, so roles never leak across workspaces", async () => {
    // Workspace A: OWNER_ID is an owner. Workspace A2: MEMBER_ID is a member.
    const workspaceA = await createWorkspaceForUser(
      OWNER_ID,
      "Role Isolation A",
      db,
    );
    const workspaceA2 = await createWorkspaceForUser(
      OWNER_ID,
      "Role Isolation A2",
      db,
    );
    await db.insert(membership).values({
      workspaceId: workspaceA2.id,
      userId: MEMBER_ID,
      role: "member",
    });

    // Workspace B is owned by someone else and has a member and an owner invite.
    const workspaceB = await createWorkspaceForUser(
      OTHER_OWNER_ID,
      "Role Isolation B",
      db,
    );
    const memberInvite = await createInvite(
      OTHER_OWNER_ID,
      workspaceB.id,
      { role: "member" },
      db,
    );
    const ownerInvite = await createInvite(
      OTHER_OWNER_ID,
      workspaceB.id,
      { role: "owner" },
      db,
    );

    // An owner of A who accepts a member invite into B becomes only a member.
    await acceptInvite(OWNER_ID, memberInvite.token, db);
    expect(await membershipFor(workspaceB.id, OWNER_ID)).toEqual({
      role: "member",
    });
    expect(await membershipFor(workspaceA.id, OWNER_ID)).toEqual({
      role: "owner",
    });

    // A plain member of A2 who accepts an owner invite into B is owner in B
    // only; their existing role in A2 is unchanged.
    const acceptedAsOwner = await acceptInvite(
      MEMBER_ID,
      ownerInvite.token,
      db,
    );
    expect(acceptedAsOwner.role).toBe("owner");
    expect(await membershipFor(workspaceB.id, MEMBER_ID)).toEqual({
      role: "owner",
    });
    expect(await membershipFor(workspaceA2.id, MEMBER_ID)).toEqual({
      role: "member",
    });
  });

  it("lets only one of two sequential accepts for the same token succeed", async () => {
    const created = await setupWorkspace("Single Use Lab");
    const invite = await createInvite(OWNER_ID, created.id, {}, db);

    await acceptInvite(OUTSIDER_ID, invite.token, db);
    await expectInviteError(acceptInvite(LATE_ID, invite.token, db), "accepted");

    expect(await membershipFor(created.id, OUTSIDER_ID)).toEqual({
      role: "member",
    });
    expect(await membershipFor(created.id, LATE_ID)).toBeNull();
  });
});

describe("listPendingInvites", () => {
  it("lists only unaccepted, unexpired invites with role and expiry", async () => {
    const created = await setupWorkspace("Pending Lab");
    const first = await createInvite(
      OWNER_ID,
      created.id,
      { role: "member" },
      db,
    );
    const second = await createInvite(
      OWNER_ID,
      created.id,
      { role: "owner" },
      db,
    );
    const used = await createInvite(OWNER_ID, created.id, {}, db);
    const expired = await createInvite(OWNER_ID, created.id, {}, db);

    await acceptInvite(OUTSIDER_ID, used.token, db);
    await db
      .update(invitation)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(invitation.id, expired.id));

    const pending = await listPendingInvites(created.id, db);
    const pendingIds = pending.map((item) => item.id);
    expect(pendingIds).toEqual(expect.arrayContaining([first.id, second.id]));
    expect(pendingIds).not.toContain(used.id);
    expect(pendingIds).not.toContain(expired.id);
    expect(pendingIds).toHaveLength(2);

    for (const item of pending) {
      expect(item.invitedByName).toBe("Alex Morgan");
      expect(item.expiresAt).toBeInstanceOf(Date);
      expect(item.expiresAt.getTime()).toBeGreaterThan(Date.now());
    }
    expect(pending.find((item) => item.id === second.id)?.role).toBe("owner");
  });
});

describe("rotateInvite", () => {
  it("replaces the token hash and expiry, invalidates the old link, and logs invite.rotated", async () => {
    const created = await setupWorkspace("Rotate Lab");
    const invite = await createInvite(
      OWNER_ID,
      created.id,
      { role: "owner" },
      db,
    );
    const [beforeRow] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, invite.id));

    const before = Date.now();
    const rotated = await rotateInvite(OWNER_ID, created.id, invite.id, db);
    const after = Date.now();
    const ttlMs = INVITE_TTL_DAYS * 24 * 60 * 60 * 1000;

    expect(rotated.id).toBe(invite.id);
    expect(rotated.role).toBe("owner");
    expect(rotated.token).not.toBe(invite.token);
    expect(rotated.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(rotated.expiresAt.getTime()).toBeGreaterThanOrEqual(before + ttlMs);
    expect(rotated.expiresAt.getTime()).toBeLessThanOrEqual(after + ttlMs);

    const [row] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, invite.id));
    expect(row?.tokenHash).toBe(hashInviteToken(rotated.token));
    expect(row?.tokenHash).not.toBe(beforeRow?.tokenHash);
    expect(row?.role).toBe("owner");
    expect(row?.acceptedAt).toBeNull();

    // The old raw token is dead; the replacement opens the pending invite.
    await expect(getInviteByToken(invite.token, db)).resolves.toBeNull();
    const pending = await getInviteByToken(rotated.token, db);
    expect(pending).toMatchObject({
      id: invite.id,
      role: "owner",
      status: "pending",
    });

    const logs = await db
      .select()
      .from(activityLog)
      .where(
        and(
          eq(activityLog.workspaceId, created.id),
          eq(activityLog.action, "invite.rotated"),
        ),
      );
    expect(logs).toHaveLength(1);
    expect(logs[0]?.actorId).toBe(OWNER_ID);
    expect(logs[0]?.metadata).toMatchObject({
      invitationId: invite.id,
      role: "owner",
    });
    expect(JSON.stringify(logs[0]?.metadata)).not.toContain(rotated.token);
  });

  it("rejects non-owners, unknown ids, accepted invites, and expired invites without changing hashes", async () => {
    const created = await setupWorkspace("Rotate Guard Lab");
    const pending = await createInvite(OWNER_ID, created.id, {}, db);
    const [pendingBefore] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, pending.id));

    await expectInviteError(
      rotateInvite(MEMBER_ID, created.id, pending.id, db),
      "not_owner",
    );
    await expectInviteError(
      rotateInvite(OUTSIDER_ID, created.id, pending.id, db),
      "not_owner",
    );
    await expectInviteError(
      rotateInvite(OWNER_ID, created.id, "not-a-uuid", db),
      "not_found",
    );
    await expectInviteError(
      rotateInvite(
        OWNER_ID,
        created.id,
        "00000000-0000-0000-0000-000000000000",
        db,
      ),
      "not_found",
    );

    const [pendingAfter] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, pending.id));
    expect(pendingAfter?.tokenHash).toBe(pendingBefore?.tokenHash);
    expect(pendingAfter?.expiresAt.getTime()).toBe(
      pendingBefore?.expiresAt.getTime(),
    );

    const accepted = await createInvite(OWNER_ID, created.id, {}, db);
    await acceptInvite(OUTSIDER_ID, accepted.token, db);
    const [acceptedBefore] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, accepted.id));
    await expectInviteError(
      rotateInvite(OWNER_ID, created.id, accepted.id, db),
      "accepted",
    );
    const [acceptedAfter] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, accepted.id));
    expect(acceptedAfter?.tokenHash).toBe(acceptedBefore?.tokenHash);

    const expired = await createInvite(OWNER_ID, created.id, {}, db);
    const past = new Date(Date.now() - 60_000);
    await db
      .update(invitation)
      .set({ expiresAt: past })
      .where(eq(invitation.id, expired.id));
    const [expiredBefore] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, expired.id));
    await expectInviteError(
      rotateInvite(OWNER_ID, created.id, expired.id, db),
      "expired",
    );
    const [expiredAfter] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, expired.id));
    expect(expiredAfter?.tokenHash).toBe(expiredBefore?.tokenHash);

    const rotateLogs = await db
      .select()
      .from(activityLog)
      .where(
        and(
          eq(activityLog.workspaceId, created.id),
          eq(activityLog.action, "invite.rotated"),
        ),
      );
    expect(rotateLogs).toHaveLength(0);
  });
});

describe("revokeInvite", () => {
  it("deletes a pending invite, invalidates its token, and logs invite.revoked", async () => {
    const created = await setupWorkspace("Revoke Lab");
    const invite = await createInvite(
      OWNER_ID,
      created.id,
      { role: "member" },
      db,
    );

    await revokeInvite(OWNER_ID, created.id, invite.id, db);

    const rows = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, invite.id));
    expect(rows).toHaveLength(0);
    await expect(getInviteByToken(invite.token, db)).resolves.toBeNull();

    const logs = await db
      .select()
      .from(activityLog)
      .where(
        and(
          eq(activityLog.workspaceId, created.id),
          eq(activityLog.action, "invite.revoked"),
        ),
      );
    expect(logs).toHaveLength(1);
    expect(logs[0]?.actorId).toBe(OWNER_ID);
    expect(logs[0]?.metadata).toMatchObject({
      invitationId: invite.id,
      role: "member",
    });

    await expectInviteError(
      revokeInvite(OWNER_ID, created.id, invite.id, db),
      "not_found",
    );

    // Expired pending invites can still be cleaned up.
    const expired = await createInvite(OWNER_ID, created.id, {}, db);
    await db
      .update(invitation)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invitation.id, expired.id));
    await revokeInvite(OWNER_ID, created.id, expired.id, db);
    const expiredRows = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, expired.id));
    expect(expiredRows).toHaveLength(0);
  });

  it("rejects non-owners, unknown ids, and accepted invites without deleting anything", async () => {
    const created = await setupWorkspace("Revoke Guard Lab");
    const pending = await createInvite(OWNER_ID, created.id, {}, db);

    await expectInviteError(
      revokeInvite(MEMBER_ID, created.id, pending.id, db),
      "not_owner",
    );
    await expectInviteError(
      revokeInvite(OUTSIDER_ID, created.id, pending.id, db),
      "not_owner",
    );
    await expectInviteError(
      revokeInvite(OWNER_ID, created.id, "not-a-uuid", db),
      "not_found",
    );
    await expectInviteError(
      revokeInvite(
        OWNER_ID,
        created.id,
        "00000000-0000-0000-0000-000000000000",
        db,
      ),
      "not_found",
    );

    const pendingRows = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, pending.id));
    expect(pendingRows).toHaveLength(1);

    const accepted = await createInvite(OWNER_ID, created.id, {}, db);
    await acceptInvite(OUTSIDER_ID, accepted.token, db);
    await expectInviteError(
      revokeInvite(OWNER_ID, created.id, accepted.id, db),
      "accepted",
    );
    const acceptedRows = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, accepted.id));
    expect(acceptedRows).toHaveLength(1);
    expect(acceptedRows[0]?.acceptedAt).toBeInstanceOf(Date);

    const revokeLogs = await db
      .select()
      .from(activityLog)
      .where(
        and(
          eq(activityLog.workspaceId, created.id),
          eq(activityLog.action, "invite.revoked"),
        ),
      );
    expect(revokeLogs).toHaveLength(0);
  });
});
