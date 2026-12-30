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
