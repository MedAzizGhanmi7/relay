import { describe, expect, it } from "vitest";
import {
  collectFieldErrors,
  createWorkspaceSchema,
  signInSchema,
  signUpSchema,
} from "./validation";

describe("signUpSchema", () => {
  const valid = {
    name: "Alex Morgan",
    email: "Alex@Example.com",
    password: "relay1234",
    confirmPassword: "relay1234",
  };

  it("normalizes email casing and whitespace", () => {
    const result = signUpSchema.safeParse({
      ...valid,
      name: "  Alex Morgan  ",
      email: "  Alex@Example.com ",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("alex@example.com");
      expect(result.data.name).toBe("Alex Morgan");
    }
  });

  it("rejects mismatched passwords with a confirmPassword error", () => {
    const result = signUpSchema.safeParse({
      ...valid,
      confirmPassword: "relay12345",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(collectFieldErrors(result.error)).toEqual({
        confirmPassword: "Passwords do not match.",
      });
    }
  });

  it.each([
    ["short", "relay1"],
    ["no digits", "relayonly"],
    ["no letters", "12345678"],
  ])("rejects weak password (%s)", (_label, password) => {
    const result = signUpSchema.safeParse({
      ...valid,
      password,
      confirmPassword: password,
    });

    expect(result.success).toBe(false);
  });

  it("rejects invalid email", () => {
    const result = signUpSchema.safeParse({ ...valid, email: "not-an-email" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(collectFieldErrors(result.error).email).toBe(
        "Enter a valid email address.",
      );
    }
  });
});

describe("signInSchema", () => {
  it("requires a password and valid email", () => {
    const result = signInSchema.safeParse({ email: "person@team.com", password: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(collectFieldErrors(result.error)).toEqual({
        password: "Enter your password.",
      });
    }
  });
});

describe("createWorkspaceSchema", () => {
  it("trims and accepts names with punctuation", () => {
    const result = createWorkspaceSchema.safeParse({
      name: "  Bluebird Cafe · Downtown  ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("Bluebird Cafe · Downtown");
    }
  });

  it("rejects punctuation-only names", () => {
    const result = createWorkspaceSchema.safeParse({ name: "---" });
    expect(result.success).toBe(false);
  });

  it("rejects names that are too short or too long", () => {
    expect(createWorkspaceSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(
      createWorkspaceSchema.safeParse({ name: "a".repeat(61) }).success,
    ).toBe(false);
  });
});
