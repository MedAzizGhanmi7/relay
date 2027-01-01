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

export type WorkspaceSettingsState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  values?: {
    name?: string;
  };
};

export const initialWorkspaceSettingsState: WorkspaceSettingsState = {
  status: "idle",
};

export type InviteActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  rotatedInvite?: {
    url: string;
    role: "owner" | "member";
    expiresAt: string;
  };
};

export const initialInviteActionState: InviteActionState = { status: "idle" };

export type AccountFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
};

export const initialAccountFormState: AccountFormState = { status: "idle" };
