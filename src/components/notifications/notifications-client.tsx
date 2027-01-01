"use client";

import { CheckCheck, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { markAllNotificationsReadAction } from "@/app/actions/notifications";
import { Button } from "@/components/ui/button";

/**
 * Opening the notifications page counts as reading the inbox. This runs once
 * per mount and refreshes the server-rendered layout so the bell count clears.
 */
export function AutoMarkNotificationsRead({
  slug,
  unreadCount,
}: {
  slug: string;
  unreadCount: number;
}) {
  const router = useRouter();
  const startedRef = useRef(false);

  useEffect(() => {
    if (unreadCount <= 0 || startedRef.current) return;
    startedRef.current = true;

    void markAllNotificationsReadAction(slug)
      .then((result) => {
        if (result.ok) router.refresh();
      })
      .catch(() => {
        // Reading on open is a convenience; the manual button still works.
      });
  }, [router, slug, unreadCount]);

  return null;
}

export function MarkAllReadButton({
  slug,
  unreadCount,
}: {
  slug: string;
  unreadCount: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleMarkAllRead() {
    startTransition(async () => {
      const result = await markAllNotificationsReadAction(slug);
      if (result.ok) router.refresh();
    });
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleMarkAllRead}
      disabled={isPending || unreadCount === 0}
      aria-disabled={isPending || unreadCount === 0}
    >
      {isPending ? (
        <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <CheckCheck className="size-3.5" aria-hidden="true" />
      )}
      {isPending ? "Marking read..." : "Mark all read"}
    </Button>
  );
}
