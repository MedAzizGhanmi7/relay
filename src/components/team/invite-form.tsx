"use client";

import {
  Check,
  ChevronDown,
  Copy,
  Link2,
  LoaderCircle,
  Plus,
} from "lucide-react";
import { useActionState, useState } from "react";
import { createInviteAction } from "@/app/actions/invites";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { inputBaseClasses, labelClasses } from "@/components/ui/styles";
import { initialInviteFormState } from "@/lib/form-state";
import { cn, formatDate } from "@/lib/utils";

export function InviteForm({ slug }: { slug: string }) {
  const [state, formAction, pending] = useActionState(
    createInviteAction,
    initialInviteFormState,
  );
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  const roleError = state.fieldErrors?.role;
  const created = state.createdInvite;

  async function handleCopy(url: string) {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
    } catch {
      setCopiedUrl(null);
      setCopyError(
        "Could not copy automatically. Select the link and copy it manually.",
      );
    }
  }

  return (
    <div>
      <form
        action={formAction}
        className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
      >
        <input type="hidden" name="slug" value={slug} />

        <div>
          <label
            htmlFor="invite-role"
            className={cn(labelClasses, "mb-1.5 block")}
          >
            Role
          </label>
          <div className="relative">
            <select
              id="invite-role"
              name="role"
              defaultValue="member"
              className={cn(inputBaseClasses, "appearance-none pr-10")}
              aria-invalid={roleError ? true : undefined}
              aria-describedby={roleError ? "invite-role-error" : undefined}
            >
              <option value="member">Member — can read and write handoffs</option>
              <option value="owner">Owner — can also invite teammates</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
          </div>
          {roleError ? (
            <p
              id="invite-role-error"
              className="mt-1.5 text-sm font-medium text-danger"
            >
              {roleError}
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
              Creating link...
            </>
          ) : (
            <>
              <Plus className="size-4" aria-hidden="true" />
              Create invite link
            </>
          )}
        </Button>
      </form>

      {state.status === "error" && state.message ? (
        <div className="mt-4">
          <FormAlert message={state.message} />
        </div>
      ) : null}

      {created ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-5 rounded-2xl border border-ink/15 bg-lime-soft/70 p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-forest/15 bg-paper-raised text-forest"
              aria-hidden="true"
            >
              <Link2 className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug font-bold text-ink">
                Your invite link is ready
              </p>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                Copy it now and send it however you like. For security, Relay
                only stores a hash, so this link cannot be shown again. It works
                once and expires {formatDate(created.expiresAt, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
                .
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              readOnly
              value={created.url}
              aria-label="Invite link"
              onFocus={(event) => event.currentTarget.select()}
              className={cn(
                inputBaseClasses,
                "font-mono text-xs sm:min-w-0 sm:flex-1",
              )}
            />
            <Button
              type="button"
              variant="dark"
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => handleCopy(created.url)}
            >
              {copiedUrl === created.url ? (
                <>
                  <Check className="size-4" aria-hidden="true" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="size-4" aria-hidden="true" />
                  Copy link
                </>
              )}
            </Button>
          </div>

          {copyError ? (
            <p role="alert" className="mt-2 text-sm font-medium text-danger">
              {copyError}
            </p>
          ) : null}

          <p className="mt-3 font-mono text-[0.62rem] font-semibold tracking-[0.1em] text-ink-soft uppercase">
            Role: {created.role === "owner" ? "Owner" : "Member"} · Single use
          </p>
        </div>
      ) : null}
    </div>
  );
}
