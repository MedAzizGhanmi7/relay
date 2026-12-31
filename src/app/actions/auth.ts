"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import type { AuthFormState } from "@/lib/form-state";
import { sanitizeNextPath } from "@/lib/next-path";
import { getWorkspacesForUser } from "@/server/workspaces";
import {
  collectFieldErrors,
  signInSchema,
  signUpSchema,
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

  const workspaces = await getWorkspacesForUser(userId);
  const firstWorkspace = workspaces[0];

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
