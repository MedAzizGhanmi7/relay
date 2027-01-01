"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useActionState, useState } from "react";
import { renameWorkspaceAction } from "@/app/actions/workspace";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { inputBaseClasses, labelClasses } from "@/components/ui/styles";
import { initialWorkspaceSettingsState } from "@/lib/form-state";
import { cn } from "@/lib/utils";

export function RenameWorkspaceForm({
  slug,
  currentName,
}: {
  slug: string;
  currentName: string;
}) {
  const [state, formAction, pending] = useActionState(
    renameWorkspaceAction,
    initialWorkspaceSettingsState,
  );
  const [name, setName] = useState(currentName);
  const nameError = state.fieldErrors?.name;

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <input type="hidden" name="slug" value={slug} />

      {state.status === "error" && state.message ? (
        <FormAlert message={state.message} />
      ) : null}
      {state.status === "success" && state.message ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl border border-forest/20 bg-lime-soft px-3.5 py-3 text-sm font-medium text-forest"
        >
          <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {state.message}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label
            htmlFor="settings-workspace-name"
            className={cn(labelClasses, "mb-1.5 block")}
          >
            Workspace name
          </label>
          <input
            id="settings-workspace-name"
            name="name"
            type="text"
            required
            minLength={2}
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputBaseClasses}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={
              nameError
                ? "settings-workspace-name-error"
                : "settings-workspace-name-hint"
            }
          />
          {nameError ? (
            <p
              id="settings-workspace-name-error"
              className="mt-1.5 text-sm font-medium text-danger"
            >
              {nameError}
            </p>
          ) : (
            <p
              id="settings-workspace-name-hint"
              className="mt-1.5 text-xs text-ink-muted"
            >
              The workspace link stays{" "}
              <span className="font-mono text-ink-soft">/app/{slug}</span>, so
              shared links keep working.
            </p>
          )}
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
