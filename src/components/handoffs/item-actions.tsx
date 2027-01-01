"use client";

import {
  Check,
  Eye,
  LoaderCircle,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { transitionItemAction } from "@/app/actions/handoff-items";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { initialItemActionState } from "@/lib/form-state";

type ItemAction = "acknowledge" | "resolve" | "reopen";
type ItemStatus = "open" | "acknowledged" | "resolved" | "carried_forward";

type ActionSpec = {
  intent: ItemAction;
  label: string;
  pendingLabel: string;
  variant: ButtonVariant;
  icon: LucideIcon;
};

function actionsForStatus(status: ItemStatus): ActionSpec[] {
  if (status === "open") {
    return [
      {
        intent: "acknowledge",
        label: "Acknowledge",
        pendingLabel: "Acknowledging...",
        variant: "dark",
        icon: Eye,
      },
      {
        intent: "resolve",
        label: "Resolve",
        pendingLabel: "Resolving...",
        variant: "primary",
        icon: Check,
      },
    ];
  }

  if (status === "acknowledged") {
    return [
      {
        intent: "resolve",
        label: "Resolve",
        pendingLabel: "Resolving...",
        variant: "primary",
        icon: Check,
      },
    ];
  }

  if (status === "resolved") {
    return [
      {
        intent: "reopen",
        label: "Reopen",
        pendingLabel: "Reopening...",
        variant: "outline",
        icon: RotateCcw,
      },
    ];
  }

  return [];
}

export function ItemActions({
  slug,
  handoffId,
  itemId,
  status,
}: {
  slug: string;
  handoffId: string;
  itemId: string;
  status: ItemStatus;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    transitionItemAction,
    initialItemActionState,
  );
  const [pendingIntent, setPendingIntent] = useState<ItemAction | null>(null);

  useEffect(() => {
    if (state.status === "success") {
      router.refresh();
    }
  }, [router, state.status]);

  const actions = actionsForStatus(status);
  if (actions.length === 0) return null;

  return (
    <div>
      <form action={formAction} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="handoffId" value={handoffId} />
        <input type="hidden" name="itemId" value={itemId} />

        {actions.map((action) => {
          const Icon = action.icon;
          const isPending = pending && pendingIntent === action.intent;
          return (
            <Button
              key={action.intent}
              type="submit"
              name="intent"
              value={action.intent}
              size="sm"
              variant={action.variant}
              disabled={pending}
              aria-disabled={pending}
              onClick={() => setPendingIntent(action.intent)}
            >
              {isPending ? (
                <LoaderCircle
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Icon className="size-3.5" aria-hidden="true" />
              )}
              {isPending ? action.pendingLabel : action.label}
            </Button>
          );
        })}
      </form>

      {state.status === "error" && state.message ? (
        <div className="mt-3">
          <FormAlert message={state.message} />
        </div>
      ) : null}
    </div>
  );
}
