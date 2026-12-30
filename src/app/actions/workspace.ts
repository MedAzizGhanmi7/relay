"use server";

import { redirect } from "next/navigation";
import type { WorkspaceFormState } from "@/lib/form-state";
import { requireActionSession } from "@/lib/session";
import {
  collectFieldErrors,
  createWorkspaceSchema,
} from "@/lib/validation";
import { createWorkspaceForUser } from "@/server/workspaces";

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
