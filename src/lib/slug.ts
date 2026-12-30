import { randomInt } from "node:crypto";

const SUFFIX_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const SUFFIX_LENGTH = 6;
const MAX_BASE_LENGTH = 36;

/**
 * Convert a workspace name into a URL-safe base slug.
 * "Bluebird Café — Downtown" -> "bluebird-cafe-downtown"
 */
export function slugifyWorkspaceName(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_BASE_LENGTH)
    .replace(/-+$/g, "");

  return base || "workspace";
}

export function randomSlugSuffix(length = SUFFIX_LENGTH): string {
  let suffix = "";
  for (let index = 0; index < length; index += 1) {
    suffix += SUFFIX_ALPHABET[randomInt(SUFFIX_ALPHABET.length)];
  }
  return suffix;
}

export function buildWorkspaceSlug(
  name: string,
  suffix = randomSlugSuffix(),
): string {
  return `${slugifyWorkspaceName(name)}-${suffix}`;
}
