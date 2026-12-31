const MAX_NEXT_LENGTH = 512;

/**
 * Accept only same-site relative paths so `?next=` can never be used as an
 * open redirect. Returns null for anything that is not a plain "/path" value.
 */
export function sanitizeNextPath(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const next = value.trim();
  if (!next || next.length > MAX_NEXT_LENGTH) return null;
  if (!next.startsWith("/")) return null;

  // Protocol-relative ("//evil.example") and backslash tricks ("/\evil.example").
  if (next.startsWith("//") || next.includes("\\")) return null;

  // Control characters (including newlines) never belong in an app path.
  if (/[\u0000-\u001f\u007f]/.test(next)) return null;

  return next;
}

/** Build an auth screen href that preserves a validated `next` destination. */
export function authHref(
  path: "/sign-in" | "/sign-up",
  next?: string | null,
): string {
  const safeNext = sanitizeNextPath(next);
  return safeNext ? `${path}?next=${encodeURIComponent(safeNext)}` : path;
}
