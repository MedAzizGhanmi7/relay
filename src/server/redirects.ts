import { redirect } from "next/navigation";
import { sanitizeNextPath } from "@/lib/next-path";
import { getCurrentSession } from "@/lib/session";
import { getWorkspacesForUser } from "./workspaces";

/**
 * Keep signed-in users out of the auth screens: send them to their `next`
 * destination when it is a safe relative path (e.g. an invite link), otherwise
 * to their first workspace, or to onboarding if they have not created one yet.
 */
export async function redirectIfSignedIn(nextPath?: string | null): Promise<void> {
  const session = await getCurrentSession();
  if (!session) return;

  const safeNext = sanitizeNextPath(nextPath);
  if (safeNext) {
    redirect(safeNext);
  }

  const [firstWorkspace] = await getWorkspacesForUser(session.user.id);
  redirect(firstWorkspace ? `/app/${firstWorkspace.slug}` : "/onboarding");
}
