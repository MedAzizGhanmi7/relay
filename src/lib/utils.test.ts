import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "@/lib/utils";

const NOW = new Date("2026-12-31T20:00:00.000Z");

function ago(ms: number): Date {
  return new Date(NOW.getTime() - ms);
}

describe("formatRelativeTime", () => {
  it("returns just now for fresh and future timestamps", () => {
    expect(formatRelativeTime(ago(0), NOW)).toBe("just now");
    expect(formatRelativeTime(ago(44_000), NOW)).toBe("just now");
    expect(formatRelativeTime(new Date(NOW.getTime() + 5_000), NOW)).toBe(
      "just now",
    );
  });

  it("formats minutes, hours, and days", () => {
    expect(formatRelativeTime(ago(60_000), NOW)).toBe("1m ago");
    expect(formatRelativeTime(ago(59 * 60_000), NOW)).toBe("59m ago");
    expect(formatRelativeTime(ago(60 * 60_000), NOW)).toBe("1h ago");
    expect(formatRelativeTime(ago(23 * 60 * 60_000), NOW)).toBe("23h ago");
    expect(formatRelativeTime(ago(24 * 60 * 60_000), NOW)).toBe("1d ago");
    expect(formatRelativeTime(ago(6 * 24 * 60 * 60_000), NOW)).toBe("6d ago");
  });

  it("falls back to an absolute date after a week", () => {
    expect(formatRelativeTime(ago(7 * 24 * 60 * 60_000), NOW)).toBe(
      "Dec 24, 2026",
    );
  });

  it("accepts ISO strings", () => {
    expect(formatRelativeTime("2026-12-31T19:30:00.000Z", NOW)).toBe("30m ago");
  });
});
