import { and, asc, count, eq } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { activityLog, membership, user, workspace } from "@/db/schema";
import { ACTIVITY_ACTIONS } from "@/lib/activity";
import { buildWorkspaceSlug } from "@/lib/slug";
import {
  createWorkspaceSchema,
  workspaceNameSchema,
} from "@/lib/validation";

export type MemberRole = "owner" | "member";

export type WorkspaceErrorCode = "not_owner" | "not_found" | "last_owner";

export class WorkspaceError extends Error {
  readonly code: WorkspaceErrorCode;

  constructor(code: WorkspaceErrorCode, message: string) {
    super(message);
    this.name = "WorkspaceError";
    this.code = code;
  }
}

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type WorkspaceSummary = {
  id: string;
  name: string;
  slug: string;
  role: MemberRole;
  createdAt: Date;
};

export type CreatedWorkspace = {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
};

/**
 * All workspaces a user belongs to, oldest membership first.
 * This is the only entry point for "which workspaces can I open?".
 */
export async function getWorkspacesForUser(
  userId: string,
  db: Database = getDb(),
): Promise<WorkspaceSummary[]> {
  return db
    .select({
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      role: membership.role,
      createdAt: workspace.createdAt,
    })
    .from(membership)
    .innerJoin(workspace, eq(membership.workspaceId, workspace.id))
    .where(eq(membership.userId, userId))
    .orderBy(asc(membership.createdAt), asc(workspace.id));
}

/**
 * Resolve workspace access for a user by slug. Returns null when the workspace
 * does not exist OR the user is not a member; callers must not distinguish the
 * two cases to avoid leaking workspace existence.
 */
export async function getWorkspaceAccess(
  userId: string,
  slug: string,
  db: Database = getDb(),
): Promise<{
  workspace: {
    id: string;
    name: string;
    slug: string;
    createdById: string;
    createdAt: Date;
  };
  role: MemberRole;
} | null> {
  const [access] = await db
    .select({
      workspace: {
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        createdById: workspace.createdById,
        createdAt: workspace.createdAt,
      },
      role: membership.role,
    })
    .from(workspace)
    .innerJoin(
      membership,
      and(
        eq(membership.workspaceId, workspace.id),
        eq(membership.userId, userId),
      ),
    )
    .where(eq(workspace.slug, slug))
    .limit(1);

  return access ?? null;
}

export async function getWorkspaceMemberCount(
  workspaceId: string,
  db: Database = getDb(),
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(membership)
    .where(eq(membership.workspaceId, workspaceId));

  return row?.value ?? 0;
}

/**
 * Create a workspace and make the creator its owner. Runs in one transaction
 * so a workspace can never exist without an owner membership and an audit
 * record.
 */
export async function createWorkspaceForUser(
  userId: string,
  rawName: string,
  db: Database = getDb(),
): Promise<CreatedWorkspace> {
  const { name } = createWorkspaceSchema.parse({ name: rawName });
  const slug = buildWorkspaceSlug(name);

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(workspace)
      .values({
        name,
        slug,
        createdById: userId,
      })
      .returning({
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        createdAt: workspace.createdAt,
      });

    if (!created) {
      throw new Error("Workspace insert returned no row.");
    }

    await tx.insert(membership).values({
      workspaceId: created.id,
      userId,
      role: "owner",
    });

    await tx.insert(activityLog).values({
      workspaceId: created.id,
      actorId: userId,
      action: ACTIVITY_ACTIONS.workspaceCreated,
      metadata: { workspaceName: created.name },
    });

    return created;
  });
}

async function countWorkspaceOwners(
  tx: Transaction,
  workspaceId: string,
): Promise<number> {
  const [row] = await tx
    .select({ value: count() })
    .from(membership)
    .where(
      and(
        eq(membership.workspaceId, workspaceId),
        eq(membership.role, "owner"),
      ),
    );
  return Number(row?.value ?? 0);
}

/**
 * Lock the workspace and verify the actor is one of its owners. Every
 * owner-only workspace mutation funnels through this so two concurrent
 * demotions/removals serialize on the workspace row before counting owners.
 */
async function lockWorkspaceForOwner(
  tx: Transaction,
  workspaceId: string,
  actorId: string,
  notOwnerMessage: string,
): Promise<void> {
  const [actor] = await tx
    .select({ role: membership.role })
    .from(membership)
    .where(
      and(
        eq(membership.workspaceId, workspaceId),
        eq(membership.userId, actorId),
      ),
    )
    .limit(1);

  if (!actor || actor.role !== "owner") {
    throw new WorkspaceError("not_owner", notOwnerMessage);
  }

  const [locked] = await tx
    .select({ id: workspace.id })
    .from(workspace)
    .where(eq(workspace.id, workspaceId))
    .limit(1)
    .for("update");

  if (!locked) {
    throw new WorkspaceError("not_found", "This workspace no longer exists.");
  }
}

export type RenamedWorkspace = {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Rename a workspace. Owner-only; the URL slug stays unchanged so existing
 * links keep working. Logs `workspace.renamed` in the same transaction.
 */
export async function renameWorkspace(
  userId: string,
  workspaceId: string,
  rawName: string,
  db: Database = getDb(),
): Promise<RenamedWorkspace> {
  const name = workspaceNameSchema.parse(rawName);

  return db.transaction(async (tx) => {
    await lockWorkspaceForOwner(
      tx,
      workspaceId,
      userId,
      "Only workspace owners can rename this workspace.",
    );

    const [current] = await tx
      .select({
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        createdAt: workspace.createdAt,
        updatedAt: workspace.updatedAt,
      })
      .from(workspace)
      .where(eq(workspace.id, workspaceId))
      .limit(1);

    if (!current) {
      throw new WorkspaceError("not_found", "This workspace no longer exists.");
    }

    if (current.name === name) {
      return current;
    }

    const now = new Date();
    const [updated] = await tx
      .update(workspace)
      .set({ name, updatedAt: now })
      .where(eq(workspace.id, workspaceId))
      .returning({
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        createdAt: workspace.createdAt,
        updatedAt: workspace.updatedAt,
      });

    if (!updated) {
      throw new Error("Workspace update returned no row.");
    }

    await tx.insert(activityLog).values({
      workspaceId,
      actorId: userId,
      action: ACTIVITY_ACTIONS.workspaceRenamed,
      metadata: { previousName: current.name, name },
    });

    return updated;
  });
}

export type MemberRoleResult = {
  userId: string;
  role: MemberRole;
};

/**
 * Change a teammate's role. Owner-only. The last remaining owner can never be
 * demoted, so a workspace always keeps at least one owner.
 */
export async function changeMemberRole(
  actorId: string,
  workspaceId: string,
  targetUserId: string,
  role: MemberRole,
  db: Database = getDb(),
): Promise<MemberRoleResult> {
  return db.transaction(async (tx) => {
    await lockWorkspaceForOwner(
      tx,
      workspaceId,
      actorId,
      "Only workspace owners can change teammate roles.",
    );

    const [target] = await tx
      .select({ role: membership.role })
      .from(membership)
      .where(
        and(
          eq(membership.workspaceId, workspaceId),
          eq(membership.userId, targetUserId),
        ),
      )
      .limit(1)
      .for("update");

    if (!target) {
      throw new WorkspaceError(
        "not_found",
        "That teammate is not a member of this workspace.",
      );
    }

    if (target.role === role) {
      return { userId: targetUserId, role };
    }

    if (target.role === "owner" && role !== "owner") {
      const owners = await countWorkspaceOwners(tx, workspaceId);
      if (owners <= 1) {
        throw new WorkspaceError(
          "last_owner",
          "A workspace must always have at least one owner.",
        );
      }
    }

    await tx
      .update(membership)
      .set({ role })
      .where(
        and(
          eq(membership.workspaceId, workspaceId),
          eq(membership.userId, targetUserId),
        ),
      );

    const [targetUser] = await tx
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, targetUserId))
      .limit(1);

    await tx.insert(activityLog).values({
      workspaceId,
      actorId,
      action: ACTIVITY_ACTIONS.memberRoleChanged,
      metadata: {
        targetUserId,
        targetName: targetUser?.name ?? null,
        previousRole: target.role,
        role,
      },
    });

    return { userId: targetUserId, role };
  });
}

/**
 * Remove a teammate from a workspace. Owner-only. The last remaining owner can
 * never be removed, so a workspace can never become ownerless.
 */
export async function removeMember(
  actorId: string,
  workspaceId: string,
  targetUserId: string,
  db: Database = getDb(),
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockWorkspaceForOwner(
      tx,
      workspaceId,
      actorId,
      "Only workspace owners can remove teammates.",
    );

    const [target] = await tx
      .select({ role: membership.role })
      .from(membership)
      .where(
        and(
          eq(membership.workspaceId, workspaceId),
          eq(membership.userId, targetUserId),
        ),
      )
      .limit(1)
      .for("update");

    if (!target) {
      throw new WorkspaceError(
        "not_found",
        "That teammate is not a member of this workspace.",
      );
    }

    if (target.role === "owner") {
      const owners = await countWorkspaceOwners(tx, workspaceId);
      if (owners <= 1) {
        throw new WorkspaceError(
          "last_owner",
          "A workspace must always have at least one owner.",
        );
      }
    }

    await tx
      .delete(membership)
      .where(
        and(
          eq(membership.workspaceId, workspaceId),
          eq(membership.userId, targetUserId),
        ),
      );

    const [targetUser] = await tx
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, targetUserId))
      .limit(1);

    await tx.insert(activityLog).values({
      workspaceId,
      actorId,
      action: ACTIVITY_ACTIONS.memberRemoved,
      metadata: {
        targetUserId,
        targetName: targetUser?.name ?? null,
      },
    });
  });
}
