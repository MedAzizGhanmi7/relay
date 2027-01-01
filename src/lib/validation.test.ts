import { describe, expect, it } from "vitest";
import {
  collectFieldErrors,
  collectPathFieldErrors,
  changePasswordSchema,
  createHandoffSchema,
  createWorkspaceSchema,
  signInSchema,
  signUpSchema,
  updateDisplayNameSchema,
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

describe("createHandoffSchema", () => {
  it("requires a title and at least one item", () => {
    const missingTitle = createHandoffSchema.safeParse({
      title: " ",
      items: [{ title: "Fridge reading 9°C" }],
    });
    expect(missingTitle.success).toBe(false);
    if (!missingTitle.success) {
      expect(collectPathFieldErrors(missingTitle.error)).toEqual({
        title: "Give this handoff a title.",
      });
    }

    const noItems = createHandoffSchema.safeParse({
      title: "Evening → Morning",
      summary: "",
      items: [],
    });
    expect(noItems.success).toBe(false);
    if (!noItems.success) {
      expect(collectPathFieldErrors(noItems.error).items).toBe(
        "Add at least one item.",
      );
    }
  });

  it("trims fields, applies defaults, converts due dates, and drops empty optionals", () => {
    const result = createHandoffSchema.safeParse({
      title: "  Evening → Morning  ",
      summary: "  Busy night  ",
      items: [
        {
          title: "  Fridge reading 9°C  ",
          details: "   ",
          priority: "urgent",
          ownerId: " user-1 ",
          dueAt: "2026-12-31T22:00:00.000Z",
        },
        {
          title: "Delivery short two trays",
          details: "  Ask the supplier  ",
          ownerId: "",
          dueAt: "",
        },
      ],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe("Evening → Morning");
      expect(result.data.summary).toBe("Busy night");

      const [first, second] = result.data.items;
      expect(first).toMatchObject({
        title: "Fridge reading 9°C",
        details: undefined,
        priority: "urgent",
        ownerId: "user-1",
      });
      expect(first?.dueAt?.toISOString()).toBe("2026-12-31T22:00:00.000Z");

      expect(second).toMatchObject({
        title: "Delivery short two trays",
        details: "Ask the supplier",
        priority: "medium",
        ownerId: undefined,
        dueAt: undefined,
      });
    }
  });

  it("accepts an already-parsed Date for dueAt", () => {
    const dueAt = new Date("2027-01-02T09:30:00.000Z");
    const result = createHandoffSchema.safeParse({
      title: "Evening → Morning",
      items: [{ title: "Incubator check", dueAt }],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items[0]?.dueAt?.toISOString()).toBe(
        dueAt.toISOString(),
      );
    }
  });

  it("collects nested item errors by full path", () => {
    const result = createHandoffSchema.safeParse({
      title: "Evening → Morning",
      items: [{ title: "", priority: "extreme", dueAt: "not-a-date" }],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = collectPathFieldErrors(result.error);
      expect(errors["items.0.title"]).toBe(
        "Item title must be at least 2 characters.",
      );
      expect(errors["items.0.priority"]).toBe("Choose a valid priority.");
      expect(errors["items.0.dueAt"]).toBe("Choose a valid due date.");
    }
  });
});

describe("updateDisplayNameSchema", () => {
  it("trims and accepts a display name", () => {
    const result = updateDisplayNameSchema.safeParse({ name: "  Mira Chen  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("Mira Chen");
    }
  });

  it("rejects names that are too short or too long", () => {
    expect(updateDisplayNameSchema.safeParse({ name: " A " }).success).toBe(
      false,
    );
    expect(
      updateDisplayNameSchema.safeParse({ name: "a".repeat(61) }).success,
    ).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  const valid = {
    currentPassword: "relay1234",
    newPassword: "newrelay1234",
    confirmPassword: "newrelay1234",
  };

  it("accepts a strong new password with a matching confirmation", () => {
    expect(changePasswordSchema.safeParse(valid).success).toBe(true);
  });

  it("requires the current password", () => {
    const result = changePasswordSchema.safeParse({
      ...valid,
      currentPassword: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(collectFieldErrors(result.error)).toEqual({
        currentPassword: "Enter your current password.",
      });
    }
  });

  it("enforces the password policy on the new password", () => {
    for (const weak of ["short1", "relayonly", "12345678"]) {
      const result = changePasswordSchema.safeParse({
        ...valid,
        newPassword: weak,
        confirmPassword: weak,
      });
      expect(result.success).toBe(false);
    }
  });

  it("rejects a mismatched confirmation", () => {
    const result = changePasswordSchema.safeParse({
      ...valid,
      confirmPassword: "different1234",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(collectFieldErrors(result.error)).toEqual({
        confirmPassword: "Passwords do not match.",
      });
    }
  });
});
