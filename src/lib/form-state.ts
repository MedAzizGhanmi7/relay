export type AuthFormState = {
  status: "idle" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  values?: {
    name?: string;
    email?: string;
  };
};

export const initialAuthFormState: AuthFormState = { status: "idle" };

export type WorkspaceFormState = {
  status: "idle" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  values?: {
    name?: string;
  };
};

export const initialWorkspaceFormState: WorkspaceFormState = { status: "idle" };

export type InviteFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  createdInvite?: {
    url: string;
    role: "owner" | "member";
    expiresAt: string;
  };
};

export const initialInviteFormState: InviteFormState = { status: "idle" };

export type AcceptInviteState = {
  status: "idle" | "error";
  message?: string;
  workspaceSlug?: string;
};

export const initialAcceptInviteState: AcceptInviteState = { status: "idle" };

export type HandoffFormState = {
  status: "idle" | "error";
  message?: string;
  /**
   * Keyed by field path: "title", "summary", "items", or
   * "items.<index>.<field>" for repeatable item rows.
   */
  fieldErrors?: Record<string, string>;
};

export const initialHandoffFormState: HandoffFormState = { status: "idle" };

export type ItemActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

export const initialItemActionState: ItemActionState = { status: "idle" };

export type AddItemFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
};

export const initialAddItemFormState: AddItemFormState = { status: "idle" };
