import { headers } from "next/headers";

/**
 * Best-effort client identifier for rate limiting. On Vercel the left-most
 * `x-forwarded-for` entry is the client supplied by the edge proxy. Returns
 * null when no forwarding header exists (local dev, tests) so callers can fall
 * back to an authenticated identifier instead of lumping everyone together.
 */
export async function getClientAddress(): Promise<string | null> {
  const headerList = await headers();

  const forwarded = headerList.get("x-forwarded-for");
  const forwardedIp = forwarded?.split(",")[0]?.trim();
  if (forwardedIp) return forwardedIp;

  const realIp = headerList.get("x-real-ip")?.trim();
  return realIp || null;
}
