"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { acceptInviteAction } from "@/app/actions/invites";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { initialAcceptInviteState } from "@/lib/form-state";

export function AcceptInviteButton({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(
    acceptInviteAction,
    initialAcceptInviteState,
  );

  return (
    <div className="mt-7">
      {state.message ? (
        <div className="mb-4 space-y-2">
          <FormAlert message={state.message} />
          {state.workspaceSlug ? (
            <Link
              href={`/app/${state.workspaceSlug}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink underline decoration-signal decoration-2 underline-offset-4 transition-colors hover:text-signal-deep"
            >
              Open workspace
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      ) : null}

      <form action={formAction}>
        <input type="hidden" name="token" value={token} />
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
              Joining workspace...
            </>
          ) : (
            <>
              Accept invite
              <ArrowRight className="size-4" aria-hidden="true" />
            </>
          )}
        </Button>
      </form>
    </div>
  );
}
