import { headers } from "next/headers";

/**
 * Best-effort absolute origin of the current request, used to build copyable
 * invite URLs. Prefers proxy headers (set by Vercel) and falls back to
 * BETTER_AUTH_URL / localhost in tests and local development.
 */
export async function getRequestOrigin(): Promise<string> {
  const headerList = await headers();
  const hostHeader =
    headerList.get("x-forwarded-host") ?? headerList.get("host");
  const host = hostHeader?.split(",")[0]?.trim();

  if (!host) {
    return process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000";
  }

  const forwardedProto = headerList
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const proto =
    forwardedProto ||
    (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? "http" : "https");

  return `${proto}://${host}`;
}
