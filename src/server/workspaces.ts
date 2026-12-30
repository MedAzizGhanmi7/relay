import { and, asc, count, eq } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { activityLog, membership, workspace } from "@/db/schema";
import { ACTIVITY_ACTIONS } from "@/lib/activity";
import { buildWorkspaceSlug } from "@/lib/slug";
import { createWorkspaceSchema } from "@/lib/validation";

export type MemberRole = "owner" | "member";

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
