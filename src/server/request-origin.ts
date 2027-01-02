import { headers } from "next/headers";

function fallbackOrigin(): string {
  return process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000";
}

/**
 * Best-effort absolute origin of the current request, used to build copyable
 * invite URLs. Prefers proxy headers (set by Vercel) and falls back to
 * BETTER_AUTH_URL / localhost in tests and local development. Never throws:
 * invite creation should not fail because headers were unavailable.
 */
export async function getRequestOrigin(): Promise<string> {
  let host: string | undefined;
  let forwardedProto: string | undefined;

  try {
    const headerList = await headers();
    const hostHeader =
      headerList.get("x-forwarded-host") ?? headerList.get("host");
    host = hostHeader?.split(",")[0]?.trim();
    forwardedProto = headerList
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim();
  } catch {
    return fallbackOrigin();
  }

  if (!host) {
    return fallbackOrigin();
  }

  const proto =
    forwardedProto ||
    (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? "http" : "https");

  return `${proto}://${host}`;
}
