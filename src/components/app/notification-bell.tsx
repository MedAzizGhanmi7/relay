import { Bell } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function NotificationBell({
  slug,
  unreadCount,
  className,
}: {
  slug: string;
  unreadCount: number;
  className?: string;
}) {
  const label =
    unreadCount > 0
      ? `Notifications, ${unreadCount} unread`
      : "Notifications";

  return (
    <Link
      href={`/app/${slug}/notifications`}
      aria-label={label}
      title={label}
      className={cn(
        "relative inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-ink-soft transition-colors hover:border-ink hover:text-ink",
        className,
      )}
    >
      <Bell className="size-4" aria-hidden="true" />
      {unreadCount > 0 ? (
        <span className="absolute -top-1 -right-1 inline-flex min-w-5 items-center justify-center rounded-full border border-ink bg-signal px-1.5 py-0.5 font-mono text-[0.6rem] leading-none font-bold text-white">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      ) : null}
    </Link>
  );
}
