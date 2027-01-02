"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { HandoffFormState } from "@/lib/form-state";
import { requireActionSession } from "@/lib/session";
import {
  collectPathFieldErrors,
  createHandoffSchema,
} from "@/lib/validation";
import {
  createHandoff,
  HandoffError,
  type HandoffSummary,
} from "@/server/handoffs";
import { getWorkspaceAccess } from "@/server/workspaces";

function readField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createHandoffAction(
  prevState: HandoffFormState,
  formData: FormData,
): Promise<HandoffFormState> {
  void prevState;

  const session = await requireActionSession();
  const slug = readField(formData, "slug");
  const title = readField(formData, "title");
  const summary = readField(formData, "summary");
  const rawItems = readField(formData, "items");

  let items: unknown;
  try {
    items = rawItems ? JSON.parse(rawItems) : [];
  } catch {
    return {
      status: "error",
      fieldErrors: { items: "Add at least one item." },
    };
  }

  const parsed = createHandoffSchema.safeParse({ title, summary, items });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: collectPathFieldErrors(parsed.error),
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
    };
  }
  if (!access) {
    return {
      status: "error",
      message: "You do not have access to this workspace.",
    };
  }

  let created: HandoffSummary;
  try {
    created = await createHandoff(
      session.user.id,
      access.workspace.id,
      parsed.data,
    );
  } catch (error) {
    if (error instanceof HandoffError) {
      return { status: "error", message: error.message };
    }
    console.error("Handoff creation failed:", error);
    return {
      status: "error",
      message: "We could not create this handoff. Please try again.",
    };
  }

  revalidatePath(`/app/${slug}`);
  revalidatePath(`/app/${slug}/handoffs`);
  redirect(`/app/${slug}/handoffs/${created.id}`);
}
