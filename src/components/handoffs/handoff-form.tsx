"use client";

import {
  ArrowRight,
  ChevronDown,
  LoaderCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { useRef, useState, useActionState } from "react";
import { createHandoffAction } from "@/app/actions/handoffs";
import { Button, ButtonLink } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { inputBaseClasses, labelClasses } from "@/components/ui/styles";
import { initialHandoffFormState } from "@/lib/form-state";
import type { ItemPriority } from "@/lib/validation";
import { cn } from "@/lib/utils";

const MAX_ITEMS = 50;

const PRIORITIES: { value: ItemPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

type MemberOption = { id: string; name: string };

type ItemRow = {
  key: string;
  title: string;
  details: string;
  priority: ItemPriority;
  ownerId: string;
  dueAt: string;
};

function newRow(key: string): ItemRow {
  return {
    key,
    title: "",
    details: "",
    priority: "medium",
    ownerId: "",
    dueAt: "",
  };
}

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

export function HandoffForm({
  slug,
  members,
}: {
  slug: string;
  members: MemberOption[];
}) {
  const [state, formAction, pending] = useActionState(
    createHandoffAction,
    initialHandoffFormState,
  );
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [rows, setRows] = useState<ItemRow[]>(() => [newRow("item-1")]);
  const nextRowKey = useRef(2);

  const fieldErrors = state.fieldErrors ?? {};
  const titleError = fieldErrors.title;
  const summaryError = fieldErrors.summary;
  const itemsError = fieldErrors.items;

  function addRow() {
    setRows((current) => {
      if (current.length >= MAX_ITEMS) return current;
      const key = `item-${nextRowKey.current}`;
      nextRowKey.current += 1;
      return [...current, newRow(key)];
    });
  }

  function removeRow(key: string) {
    setRows((current) => {
      if (current.length <= 1) return current;
      return current.filter((row) => row.key !== key);
    });
  }

  function updateRow(key: string, patch: Partial<ItemRow>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  const itemsPayload = rows.map((row) => ({
    title: row.title,
    details: row.details,
    priority: row.priority,
    ownerId: row.ownerId,
    dueAt: localDateTimeToIso(row.dueAt),
  }));

  return (
    <form action={formAction} className="space-y-8">
      <input type="hidden" name="slug" value={slug} />
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(itemsPayload)}
        readOnly
      />

      {state.message ? <FormAlert message={state.message} /> : null}

      <div className="space-y-5">
        <div>
          <label
            htmlFor="handoff-title"
            className={cn(labelClasses, "mb-1.5 block")}
          >
            Handoff title
          </label>
          <input
            id="handoff-title"
            name="title"
            type="text"
            autoFocus
            autoComplete="off"
            maxLength={80}
            placeholder="Evening → Morning"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={inputBaseClasses}
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? "handoff-title-error" : undefined}
          />
          <FieldError id="handoff-title-error" message={titleError} />
          {!titleError ? (
            <p className="mt-1.5 text-sm text-ink-muted">
              Name the shift handover, e.g. “Evening → Morning”.
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="handoff-summary"
            className={cn(labelClasses, "mb-1.5 block")}
          >
            Summary{" "}
            <span className="font-normal text-ink-muted">(optional)</span>
          </label>
          <textarea
            id="handoff-summary"
            name="summary"
            rows={3}
            maxLength={500}
            placeholder="One or two lines for the incoming shift."
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            className={cn(inputBaseClasses, "h-auto min-h-24 resize-y py-3")}
            aria-invalid={summaryError ? true : undefined}
            aria-describedby={summaryError ? "handoff-summary-error" : undefined}
          />
          <FieldError id="handoff-summary-error" message={summaryError} />
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-7">
          <div>
            <h2 className="font-display text-2xl leading-tight font-bold tracking-[-0.03em]">
              Items
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
              Add at least one open item. Anything still open or acknowledged
              carries forward automatically when the next handoff is created.
            </p>
          </div>
          <span className="rounded-full border border-line bg-paper px-3 py-1 font-mono text-[0.6rem] font-semibold tracking-[0.12em] text-ink-soft uppercase">
            {rows.length} {rows.length === 1 ? "item" : "items"}
          </span>
        </div>

        {itemsError ? (
          <div className="mt-4">
            <FormAlert message={itemsError} />
          </div>
        ) : null}

        <ol className="mt-4 space-y-4">
          {rows.map((row, index) => {
            const number = index + 1;
            const prefix = `items.${index}`;
            const rowError = (field: string) =>
              fieldErrors[`${prefix}.${field}`];

            const titleErr = rowError("title");
            const detailsErr = rowError("details");
            const priorityErr = rowError("priority");
            const ownerErr = rowError("ownerId");
            const dueErr = rowError("dueAt");

            const titleId = `${row.key}-title`;
            const detailsId = `${row.key}-details`;
            const priorityId = `${row.key}-priority`;
            const ownerId = `${row.key}-owner`;
            const dueId = `${row.key}-due`;

            return (
              <li key={row.key}>
                <fieldset className="rounded-2xl border border-line bg-paper p-4 sm:p-5">
                  <legend className="px-1 font-mono text-[0.62rem] font-semibold tracking-[0.14em] text-ink-muted uppercase">
                    Item {number}
                  </legend>

                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-bold text-ink">
                      What needs a hand?
                    </p>
                    {rows.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeRow(row.key)}
                        aria-label={`Remove item ${number}`}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper-raised px-2.5 py-1 text-xs font-semibold text-ink-soft transition-colors hover:border-danger/40 hover:text-danger"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-3">
                    <label
                      htmlFor={titleId}
                      className={cn(labelClasses, "mb-1.5 block")}
                    >
                      Title
                    </label>
                    <input
                      id={titleId}
                      type="text"
                      aria-label={`Item ${number} title`}
                      autoComplete="off"
                      maxLength={140}
                      placeholder="e.g. Fridge reading 9°C"
                      value={row.title}
                      onChange={(event) =>
                        updateRow(row.key, { title: event.target.value })
                      }
                      className={inputBaseClasses}
                      aria-invalid={titleErr ? true : undefined}
                      aria-describedby={
                        titleErr ? `${titleId}-error` : undefined
                      }
                    />
                    <FieldError id={`${titleId}-error`} message={titleErr} />
                  </div>

                  <div className="mt-4">
                    <label
                      htmlFor={detailsId}
                      className={cn(labelClasses, "mb-1.5 block")}
                    >
                      Details{" "}
                      <span className="font-normal text-ink-muted">
                        (optional)
                      </span>
                    </label>
                    <textarea
                      id={detailsId}
                      aria-label={`Item ${number} details`}
                      rows={2}
                      maxLength={1000}
                      placeholder="Context the next shift needs to act on it."
                      value={row.details}
                      onChange={(event) =>
                        updateRow(row.key, { details: event.target.value })
                      }
                      className={cn(
                        inputBaseClasses,
                        "h-auto min-h-20 resize-y py-3",
                      )}
                      aria-invalid={detailsErr ? true : undefined}
                      aria-describedby={
                        detailsErr ? `${detailsId}-error` : undefined
                      }
                    />
                    <FieldError id={`${detailsId}-error`} message={detailsErr} />
                  </div>

                  <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor={priorityId}
                        className={cn(labelClasses, "mb-1.5 block")}
                      >
                        Priority
                      </label>
                      <div className="relative">
                        <select
                          id={priorityId}
                          aria-label={`Item ${number} priority`}
                          value={row.priority}
                          onChange={(event) =>
                            updateRow(row.key, {
                              priority: event.target.value as ItemPriority,
                            })
                          }
                          className={cn(inputBaseClasses, "appearance-none pr-10")}
                          aria-invalid={priorityErr ? true : undefined}
                          aria-describedby={
                            priorityErr ? `${priorityId}-error` : undefined
                          }
                        >
                          {PRIORITIES.map((priority) => (
                            <option key={priority.value} value={priority.value}>
                              {priority.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink-muted"
                          aria-hidden="true"
                        />
                      </div>
                      <FieldError
                        id={`${priorityId}-error`}
                        message={priorityErr}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={ownerId}
                        className={cn(labelClasses, "mb-1.5 block")}
                      >
                        Owner{" "}
                        <span className="font-normal text-ink-muted">
                          (optional)
                        </span>
                      </label>
                      <div className="relative">
                        <select
                          id={ownerId}
                          aria-label={`Item ${number} owner`}
                          value={row.ownerId}
                          onChange={(event) =>
                            updateRow(row.key, { ownerId: event.target.value })
                          }
                          className={cn(inputBaseClasses, "appearance-none pr-10")}
                          aria-invalid={ownerErr ? true : undefined}
                          aria-describedby={
                            ownerErr ? `${ownerId}-error` : undefined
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
                      <FieldError id={`${ownerId}-error`} message={ownerErr} />
                    </div>

                    <div>
                      <label
                        htmlFor={dueId}
                        className={cn(labelClasses, "mb-1.5 block")}
                      >
                        Due{" "}
                        <span className="font-normal text-ink-muted">
                          (optional)
                        </span>
                      </label>
                      <input
                        id={dueId}
                        type="datetime-local"
                        aria-label={`Item ${number} due date`}
                        value={row.dueAt}
                        onChange={(event) =>
                          updateRow(row.key, { dueAt: event.target.value })
                        }
                        className={inputBaseClasses}
                        aria-invalid={dueErr ? true : undefined}
                        aria-describedby={dueErr ? `${dueId}-error` : undefined}
                      />
                      <FieldError id={`${dueId}-error`} message={dueErr} />
                    </div>
                  </div>
                </fieldset>
              </li>
            );
          })}
        </ol>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={addRow}
            disabled={rows.length >= MAX_ITEMS}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add item
          </Button>
          <p className="text-xs text-ink-muted">
            Up to {MAX_ITEMS} items per handoff.
          </p>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <ButtonLink href={`/app/${slug}/handoffs`} variant="ghost" size="lg">
          Cancel
        </ButtonLink>
        <Button
          type="submit"
          size="lg"
          disabled={pending}
          aria-disabled={pending}
          className="w-full sm:w-auto"
        >
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Creating handoff...
            </>
          ) : (
            <>
              Create handoff
              <ArrowRight className="size-4" aria-hidden="true" />
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
