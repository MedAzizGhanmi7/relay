"use client";

import { ChevronDown, LoaderCircle, Plus } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { addItemAction } from "@/app/actions/handoff-items";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { inputBaseClasses, labelClasses } from "@/components/ui/styles";
import {
  initialAddItemFormState,
  type AddItemFormState,
} from "@/lib/form-state";
import type { ItemPriority } from "@/lib/validation";
import { cn } from "@/lib/utils";

const PRIORITIES: { value: ItemPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

type MemberOption = { id: string; name: string };

function localDateTimeToIso(value: string): string {
  if (!value) return "";
  const parsed = new Date(value);
  // Leave malformed input as-is so the server schema can report it.
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-sm font-medium text-danger">
      {message}
    </p>
  );
}

export function AddItemForm({
  slug,
  handoffId,
  members,
}: {
  slug: string;
  handoffId: string;
  members: MemberOption[];
}) {
  const [state, setState] = useState<AddItemFormState>(initialAddItemFormState);
  const [pending, startTransition] = useTransition();

  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [priority, setPriority] = useState<ItemPriority>("medium");
  const [ownerId, setOwnerId] = useState("");
  const [dueAt, setDueAt] = useState("");

  const errors = state.fieldErrors ?? {};

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData();
    formData.set("slug", slug);
    formData.set("handoffId", handoffId);
    formData.set("title", title);
    formData.set("details", details);
    formData.set("priority", priority);
    formData.set("ownerId", ownerId);
    formData.set("dueAt", localDateTimeToIso(dueAt));

    startTransition(async () => {
      const result = await addItemAction(initialAddItemFormState, formData);
      setState(result);
      if (result.status === "success") {
        setTitle("");
        setDetails("");
        setPriority("medium");
        setOwnerId("");
        setDueAt("");
      }
    });
  }

  return (
    <section aria-labelledby="add-item-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="add-item-heading"
            className="font-display text-2xl leading-tight font-bold tracking-[-0.03em]"
          >
            Add an item mid-shift
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
            Something came up after the handoff went out? It joins the active
            handoff as an open item the incoming shift can acknowledge and
            resolve.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        {state.status === "error" && state.message ? (
          <FormAlert message={state.message} />
        ) : null}

        <div>
          <label
            htmlFor="add-item-title"
            className={cn(labelClasses, "mb-1.5 block")}
          >
            Item title
          </label>
          <input
            id="add-item-title"
            type="text"
            autoComplete="off"
            maxLength={140}
            placeholder="e.g. Restock the napkins"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={inputBaseClasses}
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={errors.title ? "add-item-title-error" : undefined}
          />
          <FieldError id="add-item-title-error" message={errors.title} />
        </div>

        <div>
          <label
            htmlFor="add-item-details"
            className={cn(labelClasses, "mb-1.5 block")}
          >
            Details{" "}
            <span className="font-normal text-ink-muted">(optional)</span>
          </label>
          <textarea
            id="add-item-details"
            rows={2}
            maxLength={1000}
            placeholder="Context the next shift needs to act on it."
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            className={cn(inputBaseClasses, "h-auto min-h-20 resize-y py-3")}
            aria-invalid={errors.details ? true : undefined}
            aria-describedby={
              errors.details ? "add-item-details-error" : undefined
            }
          />
          <FieldError id="add-item-details-error" message={errors.details} />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="add-item-priority"
              className={cn(labelClasses, "mb-1.5 block")}
            >
              Priority
            </label>
            <div className="relative">
              <select
                id="add-item-priority"
                value={priority}
                onChange={(event) =>
                  setPriority(event.target.value as ItemPriority)
                }
                className={cn(inputBaseClasses, "appearance-none pr-10")}
                aria-invalid={errors.priority ? true : undefined}
                aria-describedby={
                  errors.priority ? "add-item-priority-error" : undefined
                }
              >
                {PRIORITIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
            </div>
            <FieldError
              id="add-item-priority-error"
              message={errors.priority}
            />
          </div>

          <div>
            <label
              htmlFor="add-item-owner"
              className={cn(labelClasses, "mb-1.5 block")}
            >
              Owner{" "}
              <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <div className="relative">
              <select
                id="add-item-owner"
                value={ownerId}
                onChange={(event) => setOwnerId(event.target.value)}
                className={cn(inputBaseClasses, "appearance-none pr-10")}
                aria-invalid={errors.ownerId ? true : undefined}
                aria-describedby={
                  errors.ownerId ? "add-item-owner-error" : undefined
                }
              >
                <option value="">Unassigned</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
            </div>
            <FieldError id="add-item-owner-error" message={errors.ownerId} />
          </div>

          <div>
            <label
              htmlFor="add-item-due"
              className={cn(labelClasses, "mb-1.5 block")}
            >
              Due{" "}
              <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <input
              id="add-item-due"
              type="datetime-local"
              value={dueAt}
              onChange={(event) => setDueAt(event.target.value)}
              className={inputBaseClasses}
              aria-invalid={errors.dueAt ? true : undefined}
              aria-describedby={errors.dueAt ? "add-item-due-error" : undefined}
            />
            <FieldError id="add-item-due-error" message={errors.dueAt} />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-ink-muted">
            New items start as open and can be acknowledged or resolved right
            away.
          </p>
          <Button
            type="submit"
            size="md"
            disabled={pending}
            aria-disabled={pending}
            className="w-full sm:w-auto"
          >
            {pending ? (
              <>
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Adding item...
              </>
            ) : (
              <>
                <Plus className="size-4" aria-hidden="true" />
                Add item
              </>
            )}
          </Button>
        </div>
      </form>
    </section>
  );
}
