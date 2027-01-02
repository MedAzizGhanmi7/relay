"use server";

import { revalidatePath } from "next/cache";
import { requireActionSession } from "@/lib/session";
import { markAllNotificationsRead } from "@/server/notifications";
import { getWorkspaceAccess } from "@/server/workspaces";

export type MarkNotificationsReadResult = {
  ok: boolean;
  marked?: number;
};

/**
 * Mark the signed-in user's unread notifications in this workspace as read.
 * Scope comes from the session and workspace slug, never from a caller id.
 */
export async function markAllNotificationsReadAction(
  slug: string,
): Promise<MarkNotificationsReadResult> {
  const session = await requireActionSession();

  try {
    const access = await getWorkspaceAccess(session.user.id, slug);
    if (!access) {
      return { ok: false };
    }

    const marked = await markAllNotificationsRead(
      session.user.id,
      access.workspace.id,
    );
    revalidatePath(`/app/${access.workspace.slug}`, "layout");
    return { ok: true, marked };
  } catch (error) {
    console.error("Marking notifications read failed:", error);
    return { ok: false };
  }
}
