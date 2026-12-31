import { describe, expect, it } from "vitest";
import { authHref, sanitizeNextPath } from "./next-path";

describe("sanitizeNextPath", () => {
  it("accepts same-site relative paths", () => {
    expect(sanitizeNextPath("/invite/abc123")).toBe("/invite/abc123");
    expect(sanitizeNextPath("/app/bluebird-cafe-x2k4p9/team")).toBe(
      "/app/bluebird-cafe-x2k4p9/team",
    );
    expect(sanitizeNextPath("  /app/foo?tab=team  ")).toBe("/app/foo?tab=team");
  });

  it.each([
    ["absolute URL", "https://evil.example/invite/abc"],
    ["protocol-relative URL", "//evil.example/invite/abc"],
    ["backslash after slash", "/\\evil.example"],
    ["backslash inside path", "/app\\..\\evil"],
    ["javascript scheme", "javascript:alert(1)"],
    ["missing leading slash", "invite/abc"],
    ["empty string", ""],
    ["whitespace only", "   "],
    ["newline injection", "/invite/abc\nLocation: https://evil.example"],
    ["null byte", "/invite/abc\u0000"],
    ["too long", `/${"a".repeat(600)}`],
    ["non-string", 42],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(sanitizeNextPath(value)).toBeNull();
  });
});

describe("authHref", () => {
  it("encodes the next destination into the auth link", () => {
    expect(authHref("/sign-up", "/invite/token_123")).toBe(
      "/sign-up?next=%2Finvite%2Ftoken_123",
    );
    expect(authHref("/sign-in", "/app/demo?tab=team")).toBe(
      "/sign-in?next=%2Fapp%2Fdemo%3Ftab%3Dteam",
    );
  });

  it("drops unsafe next values", () => {
    expect(authHref("/sign-up", "https://evil.example")).toBe("/sign-up");
    expect(authHref("/sign-in", null)).toBe("/sign-in");
    expect(authHref("/sign-in", undefined)).toBe("/sign-in");
  });
});
