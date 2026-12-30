import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/session";
import { getWorkspacesForUser } from "./workspaces";

/**
 * Keep signed-in users out of the auth screens: send them to their first
 * workspace, or to onboarding if they have not created one yet.
 */
export async function redirectIfSignedIn(): Promise<void> {
  const session = await getCurrentSession();
  if (!session) return;

  const [firstWorkspace] = await getWorkspacesForUser(session.user.id);
  redirect(firstWorkspace ? `/app/${firstWorkspace.slug}` : "/onboarding");
}
