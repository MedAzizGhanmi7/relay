import { cache } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getWorkspaceAccess, type MemberRole } from "./workspaces";

export type WorkspaceContext = {
  user: {
    id: string;
    name: string;
    email: string;
  };
  workspace: {
    id: string;
    name: string;
    slug: string;
    createdById: string;
    createdAt: Date;
  };
  role: MemberRole;
};

/**
 * Single authorization gate for everything under /app/[slug].
 * Returns 404 for both "missing" and "not a member" so workspace slugs do not
 * leak across tenants.
 */
export const getWorkspaceContext = cache(
  async (slug: string): Promise<WorkspaceContext> => {
    const session = await requireUser();
    const access = await getWorkspaceAccess(session.user.id, slug);

    if (!access) {
      notFound();
    }

    return {
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      },
      workspace: access.workspace,
      role: access.role,
    };
  },
);
