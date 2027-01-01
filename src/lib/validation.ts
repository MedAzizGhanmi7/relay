import { z } from "zod";

export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email is too long.")
  .pipe(z.email("Enter a valid email address."));

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Use 72 characters or fewer.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

export const signUpSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Enter your full name.")
      .max(60, "Keep your name under 60 characters."),
    email: emailField,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: emailField,
  password: z
    .string()
    .min(1, "Enter your password.")
    .max(128, "Password is too long."),
});

export type SignInInput = z.infer<typeof signInSchema>;

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "Enter a display name of at least 2 characters.")
  .max(60, "Keep your display name under 60 characters.");

export const updateDisplayNameSchema = z.object({
  name: displayNameSchema,
});

export type UpdateDisplayNameInput = z.infer<typeof updateDisplayNameSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Enter your current password.")
      .max(128, "Password is too long."),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const workspaceNameSchema = z
  .string()
  .trim()
  .min(2, "Workspace name must be at least 2 characters.")
  .max(60, "Keep the workspace name under 60 characters.")
  .refine((value) => /[\p{L}\p{N}]/u.test(value), {
    message: "Include at least one letter or number.",
  });

export const createWorkspaceSchema = z.object({
  name: workspaceNameSchema,
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;

export const inviteRoleSchema = z.enum(["owner", "member"], {
  error: "Choose a valid role.",
});

export const createInviteSchema = z.object({
  role: inviteRoleSchema.default("member"),
});

export type CreateInviteInput = z.infer<typeof createInviteSchema>;

export const itemPrioritySchema = z.enum(
  ["low", "medium", "high", "urgent"],
  { error: "Choose a valid priority." },
);

export type ItemPriority = z.infer<typeof itemPrioritySchema>;

const optionalTrimmedString = (max: number, message: string) =>
  z
    .preprocess(
      (value) =>
        typeof value === "string" ? value.trim() : (value ?? undefined),
      z.string().max(max, message).optional(),
    )
    .transform((value) => (value ? value : undefined));

const optionalOwnerId = z
  .preprocess(
    (value) => (typeof value === "string" ? value.trim() : (value ?? undefined)),
    z.string().max(128, "Choose a valid owner.").optional(),
  )
  .transform((value) => (value ? value : undefined));

// Accepts an ISO timestamp (from the browser, converted from the user's local
// datetime-local value) or an already-parsed Date so the schema is idempotent.
const optionalDueAt = z
  .union([
    z.literal(""),
    z.iso.datetime({ offset: true, error: "Choose a valid due date." }),
    z.date(),
    z.undefined(),
    z.null(),
  ])
  .transform((value) => {
    if (!value) return undefined;
    return value instanceof Date ? value : new Date(value);
  })
  .optional();

export const handoffItemInputSchema = z.object({
  title: z
    .string({ error: "Add a title for every item." })
    .trim()
    .min(2, "Item title must be at least 2 characters.")
    .max(140, "Keep item titles under 140 characters."),
  details: optionalTrimmedString(1000, "Keep item details under 1000 characters."),
  priority: itemPrioritySchema.default("medium"),
  ownerId: optionalOwnerId,
  dueAt: optionalDueAt,
});

/** Raw shape accepted when adding a single item (before transforms). */
export type HandoffItemPayload = z.input<typeof handoffItemInputSchema>;
/** Parsed, normalized single-item input (Date dueAt, trimmed optionals). */
export type HandoffItemData = z.output<typeof handoffItemInputSchema>;

export const createHandoffSchema = z.object({
  title: z
    .string({ error: "Give this handoff a title." })
    .trim()
    .min(2, "Give this handoff a title.")
    .max(80, "Keep the title under 80 characters."),
  summary: optionalTrimmedString(500, "Keep the summary under 500 characters."),
  items: z
    .array(handoffItemInputSchema, { error: "Add at least one item." })
    .min(1, "Add at least one item.")
    .max(50, "Keep it to 50 items or fewer."),
});

/** Raw shape accepted by createHandoffSchema (before transforms). */
export type CreateHandoffPayload = z.input<typeof createHandoffSchema>;
/** Parsed, normalized handoff input (Date dueAt, trimmed optional fields). */
export type CreateHandoffInput = z.output<typeof createHandoffSchema>;
export type HandoffItemInput = CreateHandoffInput["items"][number];

/** Flatten Zod issues into the first error per top-level field. */
export function collectFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};

  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }

  return fieldErrors;
}

/**
 * Flatten Zod issues into the first error per full path, e.g. "items.0.title"
 * for nested repeatable rows. Array-level issues use the array field name.
 */
export function collectPathFieldErrors(
  error: z.ZodError,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};

  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".");
    if (key && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }

  return fieldErrors;
}
