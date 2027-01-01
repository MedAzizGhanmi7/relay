"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useActionState, useState } from "react";
import {
  changePasswordAction,
  updateDisplayNameAction,
} from "@/app/actions/auth";
import { PasswordField } from "@/components/auth/password-field";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { inputBaseClasses, labelClasses } from "@/components/ui/styles";
import { initialAccountFormState } from "@/lib/form-state";
import { cn } from "@/lib/utils";

function SuccessNote({ message }: { message: string }) {
  return (
    <p
      role="status"
      className="flex items-start gap-2 rounded-xl border border-forest/20 bg-lime-soft px-3.5 py-3 text-sm font-medium text-forest"
    >
      <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

export function DisplayNameForm({
  initialName,
  email,
}: {
  initialName: string;
  email: string;
}) {
  const [state, formAction, pending] = useActionState(
    updateDisplayNameAction,
    initialAccountFormState,
  );
  const [name, setName] = useState(initialName);
  const nameError = state.fieldErrors?.name;

  return (
    <form action={formAction} className="mt-5 space-y-4">
      {state.status === "error" && state.message ? (
        <FormAlert message={state.message} />
      ) : null}
      {state.status === "success" && state.message ? (
        <SuccessNote message={state.message} />
      ) : null}

      <div>
        <label
          htmlFor="account-email"
          className={cn(labelClasses, "mb-1.5 block")}
        >
          Email
        </label>
        <input
          id="account-email"
          type="email"
          value={email}
          readOnly
          className={cn(
            inputBaseClasses,
            "cursor-default bg-paper text-ink-soft",
          )}
          aria-describedby="account-email-hint"
        />
        <p id="account-email-hint" className="mt-1.5 text-xs text-ink-muted">
          Your sign-in email is fixed for now. It is never shown to teammates
          outside workspace member lists.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label
            htmlFor="account-name"
            className={cn(labelClasses, "mb-1.5 block")}
          >
            Display name
          </label>
          <input
            id="account-name"
            name="name"
            type="text"
            required
            minLength={2}
            maxLength={60}
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputBaseClasses}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? "account-name-error" : undefined}
          />
          {nameError ? (
            <p
              id="account-name-error"
              className="mt-1.5 text-sm font-medium text-danger"
            >
              {nameError}
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full sm:w-auto"
          disabled={pending}
          aria-disabled={pending}
        >
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Saving...
            </>
          ) : (
            "Save name"
          )}
        </Button>
      </div>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState(
    changePasswordAction,
    initialAccountFormState,
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const currentError = state.fieldErrors?.currentPassword;
  const newError = state.fieldErrors?.newPassword;
  const confirmError = state.fieldErrors?.confirmPassword;

  return (
    <form action={formAction} className="mt-5 space-y-4">
      {state.status === "error" && state.message ? (
        <FormAlert message={state.message} />
      ) : null}
      {state.status === "success" && state.message ? (
        <SuccessNote message={state.message} />
      ) : null}

      <PasswordField
        id="account-current-password"
        name="currentPassword"
        label="Current password"
        autoComplete="current-password"
        placeholder="Enter your current password"
        value={currentPassword}
        onChange={setCurrentPassword}
        error={currentError}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <PasswordField
          id="account-new-password"
          name="newPassword"
          label="New password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={newPassword}
          onChange={setNewPassword}
          error={newError}
          hint="Use at least 8 characters with a letter and a number."
        />
        <PasswordField
          id="account-confirm-password"
          name="confirmPassword"
          label="Confirm new password"
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          error={confirmError}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-md text-xs leading-relaxed text-ink-muted">
          Changing your password signs out every other browser. You stay signed
          in here.
        </p>
        <Button
          type="submit"
          size="lg"
          className="w-full sm:w-auto"
          disabled={pending}
          aria-disabled={pending}
        >
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Updating...
            </>
          ) : (
            "Update password"
          )}
        </Button>
      </div>
    </form>
  );
}
