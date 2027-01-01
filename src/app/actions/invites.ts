"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type {
  AcceptInviteState,
  InviteActionState,
  InviteFormState,
} from "@/lib/form-state";
import { requireActionSession } from "@/lib/session";
import { collectFieldErrors, createInviteSchema } from "@/lib/validation";
import {
  acceptInvite,
  createInvite,
  InviteError,
  revokeInvite,
  rotateInvite,
  type AcceptedInvite,
} from "@/server/invites";
import { getRequestOrigin } from "@/server/request-origin";
import { getWorkspaceAccess } from "@/server/workspaces";

function readField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createInviteAction(
  prevState: InviteFormState,
  formData: FormData,
): Promise<InviteFormState> {
  void prevState;

  const session = await requireActionSession();
  const slug = readField(formData, "slug");
  const role = readField(formData, "role") || "member";

  const parsed = createInviteSchema.safeParse({ role });
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: collectFieldErrors(parsed.error),
    };
  }

  const access = await getWorkspaceAccess(session.user.id, slug);
  if (!access || access.role !== "owner") {
    return {
      status: "error",
      message: "Only workspace owners can invite teammates.",
    };
  }

  let created: Awaited<ReturnType<typeof createInvite>>;
  try {
    created = await createInvite(session.user.id, access.workspace.id, {
      role: parsed.data.role,
    });
  } catch (error) {
    if (error instanceof InviteError) {
      return { status: "error", message: error.message };
    }
    console.error("Invite creation failed:", error);
    return {
      status: "error",
      message: "We could not create the invite link. Please try again.",
    };
  }

  const origin = await getRequestOrigin();
  const inviteUrl = `${origin}/invite/${created.token}`;

  revalidatePath(`/app/${access.workspace.slug}/team`);

  return {
    status: "success",
    createdInvite: {
      url: inviteUrl,
      role: created.role,
      expiresAt: created.expiresAt.toISOString(),
    },
  };
}

export async function rotateInviteAction(
  prevState: InviteActionState,
  formData: FormData,
): Promise<InviteActionState> {
  void prevState;

  const session = await requireActionSession();
  const slug = readField(formData, "slug");
  const inviteId = readField(formData, "inviteId");

  const access = await getWorkspaceAccess(session.user.id, slug);
  if (!access || access.role !== "owner") {
    return {
      status: "error",
      message: "Only workspace owners can manage invite links.",
    };
  }

  let rotated: Awaited<ReturnType<typeof rotateInvite>>;
  try {
    rotated = await rotateInvite(
      session.user.id,
      access.workspace.id,
      inviteId,
    );
  } catch (error) {
    if (error instanceof InviteError) {
      return { status: "error", message: error.message };
    }
    console.error("Invite rotation failed:", error);
    return {
      status: "error",
      message: "We could not replace this invite link. Please try again.",
    };
  }

  const origin = await getRequestOrigin();
  const url = `${origin}/invite/${rotated.token}`;

  revalidatePath(`/app/${access.workspace.slug}/team`);
  revalidatePath(`/app/${access.workspace.slug}/settings`);

  return {
    status: "success",
    message: "Invite link replaced. The previous link no longer works.",
    rotatedInvite: {
      url,
      role: rotated.role,
      expiresAt: rotated.expiresAt.toISOString(),
    },
  };
}

export async function revokeInviteAction(
  prevState: InviteActionState,
  formData: FormData,
): Promise<InviteActionState> {
  void prevState;

  const session = await requireActionSession();
  const slug = readField(formData, "slug");
  const inviteId = readField(formData, "inviteId");

  const access = await getWorkspaceAccess(session.user.id, slug);
  if (!access || access.role !== "owner") {
    return {
      status: "error",
      message: "Only workspace owners can manage invite links.",
    };
  }

  try {
    await revokeInvite(session.user.id, access.workspace.id, inviteId);
  } catch (error) {
    if (error instanceof InviteError) {
      return { status: "error", message: error.message };
    }
    console.error("Invite revocation failed:", error);
    return {
      status: "error",
      message: "We could not revoke this invite link. Please try again.",
    };
  }

  revalidatePath(`/app/${access.workspace.slug}/team`);
  revalidatePath(`/app/${access.workspace.slug}/settings`);

  return { status: "success", message: "Invite link revoked." };
}

export async function acceptInviteAction(
  prevState: AcceptInviteState,
  formData: FormData,
): Promise<AcceptInviteState> {
  void prevState;

  const session = await requireActionSession();
  const token = readField(formData, "token");

  let accepted: AcceptedInvite;
  try {
    accepted = await acceptInvite(session.user.id, token);
  } catch (error) {
    if (error instanceof InviteError) {
      return {
        status: "error",
        message: error.message,
        workspaceSlug: error.workspaceSlug,
      };
    }
    console.error("Invite acceptance failed:", error);
    return {
      status: "error",
      message: "We could not accept this invite. Please try again.",
    };
  }

  revalidatePath(`/app/${accepted.workspace.slug}/team`);
  redirect(`/app/${accepted.workspace.slug}`);
}
