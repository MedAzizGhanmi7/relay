"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type {
  WorkspaceFormState,
  WorkspaceSettingsState,
} from "@/lib/form-state";
import { requireActionSession } from "@/lib/session";
import {
  collectFieldErrors,
  createWorkspaceSchema,
} from "@/lib/validation";
import {
  createWorkspaceForUser,
  getWorkspaceAccess,
  renameWorkspace,
  WorkspaceError,
} from "@/server/workspaces";

function readField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createWorkspaceAction(
  prevState: WorkspaceFormState,
  formData: FormData,
): Promise<WorkspaceFormState> {
  void prevState;

  const session = await requireActionSession();
  const rawName = formData.get("name");
  const name = typeof rawName === "string" ? rawName : "";

  const parsed = createWorkspaceSchema.safeParse({ name });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: collectFieldErrors(parsed.error),
      values: { name },
    };
  }

  let created: Awaited<ReturnType<typeof createWorkspaceForUser>>;
  try {
    created = await createWorkspaceForUser(session.user.id, parsed.data.name);
  } catch (error) {
    console.error("Workspace creation failed:", error);
    return {
      status: "error",
      message: "We could not create your workspace. Please try again.",
      values: { name },
    };
  }

  redirect(`/app/${created.slug}`);
}

export async function renameWorkspaceAction(
  prevState: WorkspaceSettingsState,
  formData: FormData,
): Promise<WorkspaceSettingsState> {
  void prevState;

  const session = await requireActionSession();
  const slug = readField(formData, "slug");
  const name = readField(formData, "name");

  const parsed = createWorkspaceSchema.safeParse({ name });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: collectFieldErrors(parsed.error),
      values: { name },
    };
  }

  let access: Awaited<ReturnType<typeof getWorkspaceAccess>>;
  try {
    access = await getWorkspaceAccess(session.user.id, slug);
  } catch (error) {
    console.error("Workspace access lookup failed:", error);
    return {
      status: "error",
      message: "We could not load this workspace. Please try again.",
      values: { name },
    };
  }
  if (!access) {
    return {
      status: "error",
      message: "You do not have access to this workspace.",
      values: { name },
    };
  }

  try {
    await renameWorkspace(session.user.id, access.workspace.id, parsed.data.name);
  } catch (error) {
    if (error instanceof WorkspaceError) {
      return {
        status: "error",
        message: error.message,
        values: { name },
      };
    }
    console.error("Workspace rename failed:", error);
    return {
      status: "error",
      message: "We could not rename this workspace. Please try again.",
      values: { name },
    };
  }

  revalidatePath(`/app/${access.workspace.slug}`, "layout");
  revalidatePath(`/app/${access.workspace.slug}/settings`);

  return { status: "success", message: "Workspace name updated." };
}
