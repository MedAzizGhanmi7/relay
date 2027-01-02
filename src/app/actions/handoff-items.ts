"use server";

import { revalidatePath } from "next/cache";
import type { AddItemFormState, ItemActionState } from "@/lib/form-state";
import { requireActionSession } from "@/lib/session";
import { collectFieldErrors, handoffItemInputSchema } from "@/lib/validation";
import {
  acknowledgeItem,
  addItem,
  HandoffItemError,
  reopenItem,
  resolveItem,
  type HandoffItemAction,
} from "@/server/handoff-items";
import { getHandoffDetail } from "@/server/handoffs";
import { getWorkspaceAccess } from "@/server/workspaces";

const ITEM_ACTIONS: readonly HandoffItemAction[] = [
  "acknowledge",
  "resolve",
  "reopen",
];

const SUCCESS_MESSAGES: Record<HandoffItemAction, string> = {
  acknowledge: "Item acknowledged.",
  resolve: "Item resolved.",
  reopen: "Item reopened.",
};

function readField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function isItemAction(value: string): value is HandoffItemAction {
  return (ITEM_ACTIONS as readonly string[]).includes(value);
}

function revalidateHandoff(slug: string, handoffId: string): void {
  revalidatePath(`/app/${slug}`);
  revalidatePath(`/app/${slug}/handoffs`);
  revalidatePath(`/app/${slug}/handoffs/${handoffId}`);
}

/** Reads are wrapped so a database failure becomes a friendly message. */
async function loadAccess(userId: string, slug: string) {
  try {
    return { ok: true as const, access: await getWorkspaceAccess(userId, slug) };
  } catch (error) {
    console.error("Workspace access lookup failed:", error);
    return { ok: false as const };
  }
}

async function loadHandoff(workspaceId: string, handoffId: string) {
  try {
    return {
      ok: true as const,
      handoff: await getHandoffDetail(workspaceId, handoffId),
    };
  } catch (error) {
    console.error("Handoff lookup failed:", error);
    return { ok: false as const };
  }
}

export async function transitionItemAction(
  prevState: ItemActionState,
  formData: FormData,
): Promise<ItemActionState> {
  void prevState;

  const session = await requireActionSession();
  const slug = readField(formData, "slug");
  const handoffId = readField(formData, "handoffId");
  const itemId = readField(formData, "itemId");
  const intent = readField(formData, "intent");

  if (!isItemAction(intent)) {
    return { status: "error", message: "Choose a valid item action." };
  }

  const lookup = await loadAccess(session.user.id, slug);
  if (!lookup.ok) {
    return {
      status: "error",
      message: "We could not load this workspace. Please try again.",
    };
  }
  const access = lookup.access;
  if (!access) {
    return {
      status: "error",
      message: "You do not have access to this workspace.",
    };
  }

  // Scope the item to the handoff named in the URL before mutating: an item id
  // from another handoff or workspace is rejected without touching it. The
  // service re-checks membership and the state transition under row locks.
  const handoffResult = await loadHandoff(access.workspace.id, handoffId);
  if (!handoffResult.ok) {
    return {
      status: "error",
      message: "We could not load this handoff. Please try again.",
    };
  }
  const handoff = handoffResult.handoff;
  if (!handoff || !handoff.items.some((item) => item.id === itemId)) {
    return {
      status: "error",
      message: "This item is not part of this handoff.",
    };
  }

  try {
    if (intent === "acknowledge") {
      await acknowledgeItem(session.user.id, itemId);
    } else if (intent === "resolve") {
      await resolveItem(session.user.id, itemId);
    } else {
      await reopenItem(session.user.id, itemId);
    }
  } catch (error) {
    if (error instanceof HandoffItemError) {
      // The page may be stale (another tab or member already changed the
      // item), so refresh it to show the true state alongside the message.
      revalidateHandoff(access.workspace.slug, handoffId);
      return { status: "error", message: error.message };
    }
    console.error(`Item ${intent} failed:`, error);
    return {
      status: "error",
      message: "We could not update this item. Please try again.",
    };
  }

  revalidateHandoff(access.workspace.slug, handoffId);
  return { status: "success", message: SUCCESS_MESSAGES[intent] };
}

export async function addItemAction(
  prevState: AddItemFormState,
  formData: FormData,
): Promise<AddItemFormState> {
  void prevState;

  const session = await requireActionSession();
  const slug = readField(formData, "slug");
  const handoffId = readField(formData, "handoffId");
  const title = readField(formData, "title");
  const details = readField(formData, "details");
  const priority = readField(formData, "priority") || "medium";
  const ownerId = readField(formData, "ownerId");
  const dueAt = readField(formData, "dueAt");

  const parsed = handoffItemInputSchema.safeParse({
    title,
    details,
    priority,
    ownerId,
    dueAt,
  });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: collectFieldErrors(parsed.error),
    };
  }

  const lookup = await loadAccess(session.user.id, slug);
  if (!lookup.ok) {
    return {
      status: "error",
      message: "We could not load this workspace. Please try again.",
    };
  }
  const access = lookup.access;
  if (!access) {
    return {
      status: "error",
      message: "You do not have access to this workspace.",
    };
  }

  const handoffResult = await loadHandoff(access.workspace.id, handoffId);
  if (!handoffResult.ok) {
    return {
      status: "error",
      message: "We could not load this handoff. Please try again.",
    };
  }
  const handoff = handoffResult.handoff;
  if (!handoff) {
    return {
      status: "error",
      message: "This handoff is not available in this workspace.",
    };
  }

  if (handoff.status !== "active") {
    revalidateHandoff(access.workspace.slug, handoffId);
    return {
      status: "error",
      message: "Only the active handoff can receive new items.",
    };
  }

  try {
    await addItem(session.user.id, handoffId, parsed.data);
  } catch (error) {
    if (error instanceof HandoffItemError) {
      if (error.code === "invalid_owner") {
        return {
          status: "error",
          fieldErrors: { ownerId: error.message },
        };
      }
      if (error.code === "handoff_not_active" || error.code === "not_found") {
        revalidateHandoff(access.workspace.slug, handoffId);
      }
      return { status: "error", message: error.message };
    }
    console.error("Adding an item failed:", error);
    return {
      status: "error",
      message: "We could not add this item. Please try again.",
    };
  }

  revalidateHandoff(access.workspace.slug, handoffId);
  return { status: "success", message: "Item added to the handoff." };
}
