import { describe, expect, it } from "vitest";
import { buildWorkspaceSlug, randomSlugSuffix, slugifyWorkspaceName } from "./slug";

describe("slugifyWorkspaceName", () => {
  it("normalizes accents, punctuation, and casing", () => {
    expect(slugifyWorkspaceName("Bluebird Café — Downtown")).toBe(
      "bluebird-cafe-downtown",
    );
    expect(slugifyWorkspaceName("Maya's Morning Crew")).toBe("mayas-morning-crew");
  });

  it("falls back to workspace when nothing URL-safe remains", () => {
    expect(slugifyWorkspaceName("!!!")).toBe("workspace");
    expect(slugifyWorkspaceName("東京")).toBe("workspace");
  });

  it("caps the base length without leaving a trailing dash", () => {
    const base = slugifyWorkspaceName("a".repeat(40) + " " + "b".repeat(40));
    expect(base.length).toBeLessThanOrEqual(36);
    expect(base.endsWith("-")).toBe(false);
  });
});

describe("buildWorkspaceSlug", () => {
  it("appends a deterministic suffix when provided", () => {
    expect(buildWorkspaceSlug("Night Shift Lab", "abc234")).toBe(
      "night-shift-lab-abc234",
    );
  });

  it("generates unique-looking suffixes from the safe alphabet", () => {
    const suffixes = new Set(
      Array.from({ length: 50 }, () => randomSlugSuffix()),
    );
    expect(suffixes.size).toBeGreaterThan(45);
    for (const suffix of suffixes) {
      expect(suffix).toMatch(/^[a-z2-9]{6}$/);
    }
  });
});
