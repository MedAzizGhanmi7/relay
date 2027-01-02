"use server";

import { APIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import type { AccountFormState, AuthFormState } from "@/lib/form-state";
import { sanitizeNextPath } from "@/lib/next-path";
import { requireActionSession } from "@/lib/session";
import { getWorkspacesForUser } from "@/server/workspaces";
import {
  changePasswordSchema,
  collectFieldErrors,
  signInSchema,
  signUpSchema,
  updateDisplayNameSchema,
} from "@/lib/validation";

function readField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function isRateLimited(error: APIError): boolean {
  return error.statusCode === 429;
}

function isDuplicateEmail(error: APIError): boolean {
  const message = `${error.message} ${error.body?.message ?? ""}`.toLowerCase();
  return (
    error.statusCode === 422 ||
    error.statusCode === 400 ||
    message.includes("already exists")
  );
}

export async function signUpAction(
  prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  void prevState;

  const raw = {
    name: readField(formData, "name"),
    email: readField(formData, "email"),
    password: readField(formData, "password"),
    confirmPassword: readField(formData, "confirmPassword"),
  };
  const values = { name: raw.name, email: raw.email };
  // Re-validate on the server: a hidden field is still user input.
  const next = sanitizeNextPath(readField(formData, "next"));

  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: collectFieldErrors(parsed.error),
      values,
    };
  }

  try {
    await getAuth().api.signUpEmail({
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      if (isRateLimited(error)) {
        return {
          status: "error",
          message: "Too many attempts. Wait a minute, then try again.",
          values,
        };
      }
      if (isDuplicateEmail(error) && /already exists/i.test(error.message)) {
        return {
          status: "error",
          message:
            "An account with this email already exists. Try signing in instead.",
          values,
        };
      }
      console.error("Sign-up failed:", error.statusCode, error.message);
      return {
        status: "error",
        message: "We could not create your account. Check your details and try again.",
        values,
      };
    }

    console.error("Unexpected sign-up error:", error);
    return {
      status: "error",
      message: "Something went wrong on our side. Please try again.",
      values,
    };
  }

  redirect(next ?? "/onboarding");
}

export async function signInAction(
  prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  void prevState;

  const raw = {
    email: readField(formData, "email"),
    password: readField(formData, "password"),
  };
  const values = { email: raw.email };
  const next = sanitizeNextPath(readField(formData, "next"));

  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: collectFieldErrors(parsed.error),
      values,
    };
  }

  let userId: string;
  try {
    const result = await getAuth().api.signInEmail({
      body: {
        email: parsed.data.email,
        password: parsed.data.password,
      },
      headers: await headers(),
    });
    userId = result.user.id;
  } catch (error) {
    if (error instanceof APIError) {
      if (isRateLimited(error)) {
        return {
          status: "error",
          message: "Too many attempts. Wait a minute, then try again.",
          values,
        };
      }
      return {
        status: "error",
        message: "Email or password is incorrect.",
        values,
      };
    }

    console.error("Unexpected sign-in error:", error);
    return {
      status: "error",
      message: "Something went wrong on our side. Please try again.",
      values,
    };
  }

  if (next) {
    redirect(next);
  }

  let firstWorkspace: { slug: string } | undefined;
  try {
    const workspaces = await getWorkspacesForUser(userId);
    firstWorkspace = workspaces[0];
  } catch (error) {
    // The session is already valid; onboarding re-checks for a workspace and
    // has its own error boundary if the database is still unavailable.
    console.error("Loading workspaces after sign-in failed:", error);
    redirect("/onboarding");
  }

  redirect(firstWorkspace ? `/app/${firstWorkspace.slug}` : "/onboarding");
}

export async function signOutAction(): Promise<void> {
  try {
    await getAuth().api.signOut({ headers: await headers() });
  } catch (error) {
    console.error("Sign-out failed:", error);
  }
  redirect("/");
}

export async function updateDisplayNameAction(
  prevState: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  void prevState;

  const session = await requireActionSession();
  const name = readField(formData, "name");

  const parsed = updateDisplayNameSchema.safeParse({ name });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: collectFieldErrors(parsed.error),
    };
  }

  try {
    await getAuth().api.updateUser({
      body: { name: parsed.data.name },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      if (isRateLimited(error)) {
        return {
          status: "error",
          message: "Too many attempts. Wait a minute, then try again.",
        };
      }
      console.error("Display name update failed:", error.statusCode, error.message);
      return {
        status: "error",
        message: "We could not update your display name. Please try again.",
      };
    }
    console.error("Unexpected display name update error:", error);
    return {
      status: "error",
      message: "Something went wrong on our side. Please try again.",
    };
  }

  revalidatePath("/account");
  try {
    const workspaces = await getWorkspacesForUser(session.user.id);
    for (const workspace of workspaces) {
      revalidatePath(`/app/${workspace.slug}`, "layout");
    }
  } catch (error) {
    // The name is already saved; cached workspace shells refresh on the next
    // navigation even if this best-effort revalidation lookup fails.
    console.error("Loading workspaces after name update failed:", error);
  }

  return { status: "success", message: "Display name updated." };
}

export async function changePasswordAction(
  prevState: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  void prevState;

  await requireActionSession();
  const raw = {
    currentPassword: readField(formData, "currentPassword"),
    newPassword: readField(formData, "newPassword"),
    confirmPassword: readField(formData, "confirmPassword"),
  };

  const parsed = changePasswordSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: collectFieldErrors(parsed.error),
    };
  }

  try {
    // `revokeOtherSessions: true` inside changePassword deletes every session
    // (including this one) and mints a replacement, which makes the
    // revalidation render below read the old, now-deleted session cookie and
    // bounce to sign-in. Keep this session alive and revoke the others in a
    // separate call instead.
    await getAuth().api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      if (isRateLimited(error)) {
        return {
          status: "error",
          message: "Too many attempts. Wait a minute, then try again.",
        };
      }
      const code =
        typeof error.body?.code === "string" ? error.body.code : "";
      const message =
        `${error.message} ${error.body?.message ?? ""}`.toLowerCase();
      if (
        code === "INVALID_PASSWORD" ||
        message.includes("invalid password") ||
        message.includes("incorrect")
      ) {
        return {
          status: "error",
          message: "Your current password is incorrect.",
          fieldErrors: { currentPassword: "Your current password is incorrect." },
        };
      }
      console.error("Password change failed:", error.statusCode, error.message);
      return {
        status: "error",
        message: "We could not update your password. Check your details and try again.",
      };
    }
    console.error("Unexpected password change error:", error);
    return {
      status: "error",
      message: "Something went wrong on our side. Please try again.",
    };
  }

  try {
    await getAuth().api.revokeOtherSessions({ headers: await headers() });
  } catch (error) {
    console.error("Revoking other sessions after password change failed:", error);
    revalidatePath("/account");
    return {
      status: "success",
      message:
        "Password updated, but we could not sign out your other sessions. Use “Sign out of all sessions” below.",
    };
  }

  revalidatePath("/account");
  return {
    status: "success",
    message: "Password updated. Your other sessions were signed out.",
  };
}

export async function signOutAllSessionsAction(): Promise<void> {
  try {
    await getAuth().api.revokeSessions({ headers: await headers() });
  } catch (error) {
    console.error("Sign-out of all sessions failed:", error);
  }
  redirect("/");
}
