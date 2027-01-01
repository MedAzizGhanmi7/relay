"use client";

import {
  Check,
  Clock3,
  Copy,
  Link2,
  LoaderCircle,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useActionState, useState } from "react";
import {
  revokeInviteAction,
  rotateInviteAction,
} from "@/app/actions/invites";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { inputBaseClasses } from "@/components/ui/styles";
import { initialInviteActionState } from "@/lib/form-state";
import { cn } from "@/lib/utils";

export type PendingInviteView = {
  id: string;
  role: "owner" | "member";
  invitedByName: string;
  createdAtLabel: string;
  expiryLabel: string;
  expiresAtLabel: string;
};

function PendingInviteRow({
  slug,
  invite,
}: {
  slug: string;
  invite: PendingInviteView;
}) {
  const [rotateState, rotateAction, rotatePending] = useActionState(
    rotateInviteAction,
    initialInviteActionState,
  );
  const [revokeState, revokeAction, revokePending] = useActionState(
    revokeInviteAction,
    initialInviteActionState,
  );
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const rotated = rotateState.rotatedInvite;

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
    <li className="rounded-2xl border border-line bg-paper px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 font-mono text-[0.58rem] font-semibold tracking-[0.1em] uppercase",
              invite.role === "owner"
                ? "border-forest/20 bg-lime-soft text-forest"
                : "border-line bg-paper-raised text-ink-soft",
            )}
          >
            {invite.role === "owner" ? "Owner" : "Member"}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">
              Invite from {invite.invitedByName}
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">
              Created {invite.createdAtLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <Clock3 className="size-3.5 text-forest" aria-hidden="true" />
            {invite.expiryLabel} · {invite.expiresAtLabel}
          </span>
          <form action={rotateAction}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="inviteId" value={invite.id} />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={rotatePending || revokePending}
              aria-disabled={rotatePending || revokePending}
            >
              {rotatePending ? (
                <LoaderCircle
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <RefreshCw className="size-3.5" aria-hidden="true" />
              )}
              {rotatePending ? "Replacing..." : "Rotate"}
            </Button>
          </form>
          <form action={revokeAction}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="inviteId" value={invite.id} />
            <Button
              type="submit"
              size="sm"
              variant="ghost"
              className="text-danger hover:bg-danger-soft"
              disabled={rotatePending || revokePending}
              aria-disabled={rotatePending || revokePending}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Revoke
            </Button>
          </form>
        </div>
      </div>

      {rotateState.status === "error" && rotateState.message ? (
        <div className="mt-3">
          <FormAlert message={rotateState.message} />
        </div>
      ) : null}

      {revokeState.status === "error" && revokeState.message ? (
        <div className="mt-3">
          <FormAlert message={revokeState.message} />
        </div>
      ) : null}

      {rotated ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 rounded-xl border border-ink/15 bg-lime-soft/70 p-3.5"
        >
          <div className="flex items-start gap-2.5">
            <Link2
              className="mt-0.5 size-4 shrink-0 text-forest"
              aria-hidden="true"
            />
            <p className="text-sm leading-relaxed text-ink-soft">
              <span className="font-bold text-ink">
                New link ready — copy it now.
              </span>{" "}
              The old link no longer works, and Relay cannot show this one
              again.
            </p>
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              readOnly
              value={rotated.url}
              aria-label="Replacement invite link"
              onFocus={(event) => event.currentTarget.select()}
              className={cn(
                inputBaseClasses,
                "font-mono text-xs sm:min-w-0 sm:flex-1",
              )}
            />
            <Button
              type="button"
              variant="dark"
              size="md"
              className="w-full sm:w-auto"
              onClick={() => handleCopy(rotated.url)}
            >
              {copiedUrl === rotated.url ? (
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
        </div>
      ) : null}
    </li>
  );
}

export function PendingInvitesManager({
  slug,
  invites,
}: {
  slug: string;
  invites: PendingInviteView[];
}) {
  if (invites.length === 0) {
    return (
      <p className="mt-4 rounded-2xl border border-dashed border-line-strong bg-paper px-4 py-5 text-sm leading-relaxed text-ink-soft">
        No pending invite links. Create one from the Team page; it will show up
        here until it is accepted, rotated, revoked, or expires.
      </p>
    );
  }

  return (
    <ul className="mt-4 space-y-2">
      {invites.map((invite) => (
        <PendingInviteRow key={invite.id} slug={slug} invite={invite} />
      ))}
    </ul>
  );
}
