"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import { useActionState, useState } from "react";
import { createWorkspaceAction } from "@/app/actions/workspace";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { inputBaseClasses, labelClasses } from "@/components/ui/styles";
import { initialWorkspaceFormState } from "@/lib/form-state";
import { cn } from "@/lib/utils";

export function OnboardingForm() {
  const [state, formAction, pending] = useActionState(
    createWorkspaceAction,
    initialWorkspaceFormState,
  );
  const [name, setName] = useState("");
  const nameError = state.fieldErrors?.name;

  return (
    <form action={formAction} className="mt-8 space-y-5">
      {state.message ? <FormAlert message={state.message} /> : null}

      <div>
        <label
          htmlFor="workspace-name"
          className={cn(labelClasses, "mb-1.5 block")}
        >
          Workspace name
        </label>
        <input
          id="workspace-name"
          name="name"
          type="text"
          required
          minLength={2}
          maxLength={60}
          autoFocus
          autoComplete="organization"
          placeholder="Bluebird Cafe · Downtown"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={inputBaseClasses}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={
            nameError ? "workspace-name-error" : "workspace-name-hint"
          }
        />
        {nameError ? (
          <p
            id="workspace-name-error"
            className="mt-1.5 text-sm font-medium text-danger"
          >
            {nameError}
          </p>
        ) : (
          <p id="workspace-name-hint" className="mt-1.5 text-sm text-ink-muted">
            Use the team or location name your crew will recognize.
          </p>
        )}
      </div>

      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={pending}
        aria-disabled={pending}
      >
        {pending ? (
          <>
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Creating workspace...
          </>
        ) : (
          <>
            Create workspace
            <ArrowRight className="size-4" aria-hidden="true" />
          </>
        )}
      </Button>
    </form>
  );
}
