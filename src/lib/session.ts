import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";

/**
 * Resolve the current session from request headers. Better Auth owns the
 * session cookie and validates it against the database.
 */
export async function readSession() {
  return getAuth().api.getSession({ headers: await headers() });
}

export type AppSession = NonNullable<Awaited<ReturnType<typeof readSession>>>;

/** Memoized per render pass so layouts and pages do not double-query. */
export const getCurrentSession = cache(readSession);

/** For pages and layouts: redirect anonymous visitors to sign in. */
export async function requireUser(): Promise<AppSession> {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/sign-in");
  }
  return session;
}

/** For server actions: the caller must already have a valid session. */
export async function requireActionSession(): Promise<AppSession> {
  const session = await readSession();
  if (!session) {
    redirect("/sign-in");
  }
  return session;
}
