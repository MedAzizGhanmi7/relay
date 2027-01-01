import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { activityLog, invitation, membership, user, workspace } from "@/db/schema";
import { ACTIVITY_ACTIONS } from "@/lib/activity";
import { createInviteSchema } from "@/lib/validation";

export const INVITE_TTL_DAYS = 7;
export const INVITE_TOKEN_BYTES = 32;

export type InviteRole = "owner" | "member";

export type InviteErrorCode =
  | "not_owner"
  | "not_found"
  | "invalid"
  | "expired"
  | "accepted"
  | "already_member";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

type InviteErrorDetails = {
  workspaceSlug?: string;
  workspaceName?: string;
};

export class InviteError extends Error {
  readonly code: InviteErrorCode;
  readonly workspaceSlug?: string;
  readonly workspaceName?: string;

  constructor(
    code: InviteErrorCode,
    message: string,
    details: InviteErrorDetails = {},
  ) {
    super(message);
    this.name = "InviteError";
    this.code = code;
    this.workspaceSlug = details.workspaceSlug;
    this.workspaceName = details.workspaceName;
  }
}

export type CreatedInvite = {
  id: string;
  /** Raw token — shown once to the inviter, never stored in the database. */
  token: string;
  role: InviteRole;
  expiresAt: Date;
};

export type InviteStatus = "pending" | "accepted" | "expired";

export type InviteDetails = {
  id: string;
  role: InviteRole;
  status: InviteStatus;
  expiresAt: Date;
  acceptedAt: Date | null;
  workspace: {
    id: string;
    name: string;
    slug: string;
  };
  inviterName: string;
};

export type AcceptedInvite = {
  workspace: {
    id: string;
    name: string;
    slug: string;
  };
  role: InviteRole;
};

export type WorkspaceMember = {
  userId: string;
  name: string;
  email: string;
  role: InviteRole;
  joinedAt: Date;
};

export type PendingInvite = {
  id: string;
  role: InviteRole;
  createdAt: Date;
  expiresAt: Date;
  invitedByName: string;
};

/** Only the SHA-256 hash of a token ever reaches the database. */
export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function generateInviteToken(): string {
  // 32 random bytes → 43 URL-safe base64url characters.
  return randomBytes(INVITE_TOKEN_BYTES).toString("base64url");
}

/**
 * Create a single-use invite link for a workspace. Owner-only. The raw token is
 * returned to the caller once; the database stores only its SHA-256 hash.
 */
export async function createInvite(
  userId: string,
  workspaceId: string,
  input: { role?: InviteRole } = {},
  db: Database = getDb(),
): Promise<CreatedInvite> {
  const { role } = createInviteSchema.parse({ role: input.role ?? "member" });

  const [requester] = await db
    .select({ role: membership.role })
    .from(membership)
    .where(
      and(
        eq(membership.workspaceId, workspaceId),
        eq(membership.userId, userId),
      ),
    )
    .limit(1);

  if (!requester || requester.role !== "owner") {
    throw new InviteError(
      "not_owner",
      "Only workspace owners can invite teammates.",
    );
  }

  const token = generateInviteToken();
  const tokenHash = hashInviteToken(token);
  const expiresAt = new Date(
    Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000,
  );

  const row = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(invitation)
      .values({
        workspaceId,
        email: null,
        role,
        tokenHash,
        invitedById: userId,
        expiresAt,
      })
      .returning({ id: invitation.id, expiresAt: invitation.expiresAt });

    if (!inserted) {
      throw new Error("Invitation insert returned no row.");
    }

    await tx.insert(activityLog).values({
      workspaceId,
      actorId: userId,
      action: ACTIVITY_ACTIONS.memberInvited,
      metadata: { invitationId: inserted.id, role },
    });

    return inserted;
  });

  return { id: row.id, token, role, expiresAt: row.expiresAt };
}

async function assertInviteOwner(
  tx: Transaction,
  workspaceId: string,
  userId: string,
): Promise<void> {
  const [requester] = await tx
    .select({ role: membership.role })
    .from(membership)
    .where(
      and(
        eq(membership.workspaceId, workspaceId),
        eq(membership.userId, userId),
      ),
    )
    .limit(1);

  if (!requester || requester.role !== "owner") {
    throw new InviteError(
      "not_owner",
      "Only workspace owners can manage invite links.",
    );
  }
}

/**
 * Replace a pending invite's token with a fresh one (new hash, new 7-day
 * expiry). The old link stops working immediately. Owner-only; the new raw
 * token is returned once and never stored.
 */
export async function rotateInvite(
  userId: string,
  workspaceId: string,
  inviteId: string,
  db: Database = getDb(),
): Promise<CreatedInvite> {
  if (!UUID_PATTERN.test(inviteId)) {
    throw new InviteError("not_found", "This invite link no longer exists.");
  }

  const token = generateInviteToken();
  const tokenHash = hashInviteToken(token);
  const expiresAt = new Date(
    Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000,
  );

  return db.transaction(async (tx) => {
    await assertInviteOwner(tx, workspaceId, userId);

    const [invite] = await tx
      .select({
        id: invitation.id,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
        acceptedAt: invitation.acceptedAt,
      })
      .from(invitation)
      .where(
        and(
          eq(invitation.id, inviteId),
          eq(invitation.workspaceId, workspaceId),
        ),
      )
      .limit(1)
      .for("update");

    if (!invite) {
      throw new InviteError("not_found", "This invite link no longer exists.");
    }

    if (invite.acceptedAt) {
      throw new InviteError(
        "accepted",
        "This invite link has already been used. Create a new one instead.",
      );
    }

    if (invite.expiresAt.getTime() <= Date.now()) {
      throw new InviteError(
        "expired",
        "This invite link has already expired. Revoke it and create a new one.",
      );
    }

    const [updated] = await tx
      .update(invitation)
      .set({ tokenHash, expiresAt })
      .where(
        and(
          eq(invitation.id, invite.id),
          eq(invitation.workspaceId, workspaceId),
        ),
      )
      .returning({ role: invitation.role, expiresAt: invitation.expiresAt });

    if (!updated) {
      throw new Error("Invitation update returned no row.");
    }

    await tx.insert(activityLog).values({
      workspaceId,
      actorId: userId,
      action: ACTIVITY_ACTIONS.inviteRotated,
      metadata: { invitationId: invite.id, role: invite.role },
    });

    return {
      id: invite.id,
      token,
      role: updated.role,
      expiresAt: updated.expiresAt,
    };
  });
}

/**
 * Revoke a pending invite by deleting it, which invalidates its token
 * immediately. Owner-only; accepted invites are kept as history and cannot be
 * revoked.
 */
export async function revokeInvite(
  userId: string,
  workspaceId: string,
  inviteId: string,
  db: Database = getDb(),
): Promise<void> {
  if (!UUID_PATTERN.test(inviteId)) {
    throw new InviteError("not_found", "This invite link no longer exists.");
  }

  await db.transaction(async (tx) => {
    await assertInviteOwner(tx, workspaceId, userId);

    const [invite] = await tx
      .select({
        id: invitation.id,
        role: invitation.role,
        acceptedAt: invitation.acceptedAt,
      })
      .from(invitation)
      .where(
        and(
          eq(invitation.id, inviteId),
          eq(invitation.workspaceId, workspaceId),
        ),
      )
      .limit(1)
      .for("update");

    if (!invite) {
      throw new InviteError("not_found", "This invite link no longer exists.");
    }

    if (invite.acceptedAt) {
      throw new InviteError(
        "accepted",
        "This invite link has already been used and cannot be revoked.",
      );
    }

    await tx
      .delete(invitation)
      .where(
        and(
          eq(invitation.id, invite.id),
          eq(invitation.workspaceId, workspaceId),
        ),
      );

    await tx.insert(activityLog).values({
      workspaceId,
      actorId: userId,
      action: ACTIVITY_ACTIONS.inviteRevoked,
      metadata: { invitationId: invite.id, role: invite.role },
    });
  });
}

/**
 * Look up an invite by its raw token for the landing page. Returns null for
 * unknown tokens; accepted and expired invites are returned so the page can
 * show a specific explanation.
 */
export async function getInviteByToken(
  token: string,
  db: Database = getDb(),
): Promise<InviteDetails | null> {
  if (!token || token.length > 200) return null;

  const [row] = await db
    .select({
      id: invitation.id,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      acceptedAt: invitation.acceptedAt,
      workspace: {
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
      },
      inviterName: user.name,
    })
    .from(invitation)
    .innerJoin(workspace, eq(invitation.workspaceId, workspace.id))
    .innerJoin(user, eq(invitation.invitedById, user.id))
    .where(eq(invitation.tokenHash, hashInviteToken(token)))
    .limit(1);

  if (!row) return null;

  const status: InviteStatus = row.acceptedAt
    ? "accepted"
    : row.expiresAt.getTime() <= Date.now()
      ? "expired"
      : "pending";

  return { ...row, status };
}

/**
 * Accept an invite in a single transaction: validate the token, insert the
 * membership using the invitation's own role, mark the invitation accepted, and
 * write the `member.joined` activity record.
 *
 * The role is read from the invitation row only — callers cannot pass a role —
 * so ownership in one workspace can never leak into another.
 */
export async function acceptInvite(
  userId: string,
  token: string,
  db: Database = getDb(),
): Promise<AcceptedInvite> {
  if (!token || token.length > 200) {
    throw new InviteError("invalid", "This invite link is not valid.");
  }

  const tokenHash = hashInviteToken(token);

  return db.transaction(async (tx) => {
    // Lock the invitation row so two simultaneous accepts cannot both win.
    const [invite] = await tx
      .select({
        id: invitation.id,
        workspaceId: invitation.workspaceId,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
        acceptedAt: invitation.acceptedAt,
      })
      .from(invitation)
      .where(eq(invitation.tokenHash, tokenHash))
      .limit(1)
      .for("update");

    if (!invite) {
      throw new InviteError("invalid", "This invite link is not valid.");
    }

    const [target] = await tx
      .select({
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
      })
      .from(workspace)
      .where(eq(workspace.id, invite.workspaceId))
      .limit(1);

    if (!target) {
      throw new InviteError("invalid", "This invite link is not valid.");
    }

    if (invite.acceptedAt) {
      throw new InviteError(
        "accepted",
        "This invite link has already been used. Ask a workspace owner for a new one.",
      );
    }

    if (invite.expiresAt.getTime() <= Date.now()) {
      throw new InviteError(
        "expired",
        "This invite link has expired. Ask a workspace owner for a new one.",
      );
    }

    const [existing] = await tx
      .select({ id: membership.id })
      .from(membership)
      .where(
        and(
          eq(membership.workspaceId, invite.workspaceId),
          eq(membership.userId, userId),
        ),
      )
      .limit(1);

    if (existing) {
      throw new InviteError(
        "already_member",
        `You are already a member of ${target.name}.`,
        { workspaceSlug: target.slug, workspaceName: target.name },
      );
    }

    await tx.insert(membership).values({
      workspaceId: invite.workspaceId,
      userId,
      role: invite.role,
    });

    const marked = await tx
      .update(invitation)
      .set({ acceptedAt: new Date(), acceptedById: userId })
      .where(and(eq(invitation.id, invite.id), isNull(invitation.acceptedAt)))
      .returning({ id: invitation.id });

    if (marked.length === 0) {
      throw new InviteError(
        "accepted",
        "This invite link has already been used. Ask a workspace owner for a new one.",
      );
    }

    await tx.insert(activityLog).values({
      workspaceId: invite.workspaceId,
      actorId: userId,
      action: ACTIVITY_ACTIONS.memberJoined,
      metadata: { invitationId: invite.id, role: invite.role },
    });

    return { workspace: target, role: invite.role };
  });
}

/** All members of a workspace, oldest membership first. */
export async function listWorkspaceMembers(
  workspaceId: string,
  db: Database = getDb(),
): Promise<WorkspaceMember[]> {
  return db
    .select({
      userId: membership.userId,
      name: user.name,
      email: user.email,
      role: membership.role,
      joinedAt: membership.createdAt,
    })
    .from(membership)
    .innerJoin(user, eq(membership.userId, user.id))
    .where(eq(membership.workspaceId, workspaceId))
    .orderBy(asc(membership.createdAt), asc(user.name));
}

/**
 * Unaccepted, unexpired invites for the Team page. Tokens are not recoverable
 * here (only hashes are stored); the list only exposes role and timestamps.
 */
export async function listPendingInvites(
  workspaceId: string,
  db: Database = getDb(),
): Promise<PendingInvite[]> {
  return db
    .select({
      id: invitation.id,
      role: invitation.role,
      createdAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
      invitedByName: user.name,
    })
    .from(invitation)
    .innerJoin(user, eq(invitation.invitedById, user.id))
    .where(
      and(
        eq(invitation.workspaceId, workspaceId),
        isNull(invitation.acceptedAt),
        gt(invitation.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(invitation.createdAt));
}
