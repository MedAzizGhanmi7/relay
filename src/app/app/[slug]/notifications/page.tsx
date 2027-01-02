import type { Metadata } from "next";
import {
  Bell,
  CircleCheck,
  Eye,
  History,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import {
  AutoMarkNotificationsRead,
  MarkAllReadButton,
} from "@/components/notifications/notifications-client";
import { eyebrowClasses } from "@/components/ui/styles";
import {
  describeNotification,
  type NotificationIconKey,
} from "@/lib/notification-format";
import { cn, formatDateTime, formatRelativeTime } from "@/lib/utils";
import {
  getUnreadNotificationCount,
  listNotifications,
  type NotificationListItem,
} from "@/server/notifications";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Notifications",
  description:
    "Updates when teammates acknowledge, resolve, reopen, or carry forward items you wrote.",
};

const ICONS: Record<NotificationIconKey, LucideIcon> = {
  acknowledged: Eye,
  resolved: CircleCheck,
  reopened: RotateCcw,
  carried: History,
  unknown: Bell,
};

const TONES: Record<string, string> = {
  neutral: "border-line bg-paper text-ink-soft",
  positive: "border-forest/20 bg-lime-soft text-forest",
  signal: "border-signal/25 bg-signal-soft text-signal-deep",
  muted: "border-line bg-paper text-ink-muted",
};

function NotificationRow({
  notification,
  slug,
  now,
}: {
  notification: NotificationListItem;
  slug: string;
  now: Date;
}) {
  const descriptor = describeNotification(
    {
      type: notification.type,
      actorName: notification.actorName,
      itemTitle: notification.itemTitle,
      handoffId: notification.handoffId,
      handoffSequence: notification.handoffSequence,
      handoffTitle: notification.handoffTitle,
    },
    { slug },
  );
  const Icon = ICONS[descriptor.icon];
  const unread = notification.readAt === null;
  const relative = formatRelativeTime(notification.createdAt, now);
  const absolute = formatDateTime(notification.createdAt);

  return (
    <li
      className={cn(
        "flex items-start gap-3.5 px-5 py-4 sm:gap-4 sm:px-7",
        unread && "bg-lime-soft/25",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border",
          TONES[descriptor.tone] ?? TONES.neutral,
        )}
        aria-hidden="true"
      >
        <Icon className="size-4" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <p className="text-sm leading-relaxed break-words text-ink-soft">
            {descriptor.parts.map((part, index) =>
              part.type === "link" ? (
                <Link
                  key={index}
                  href={part.href}
                  className="font-semibold text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-signal-deep"
                >
                  {part.value}
                </Link>
              ) : part.type === "entity" ? (
                <span key={index} className="font-semibold text-ink">
                  {part.value}
                </span>
              ) : (
                <span key={index}>{part.value}</span>
              ),
            )}
          </p>
          {unread ? (
            <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border border-signal/25 bg-signal-soft px-2 py-0.5 font-mono text-[0.54rem] font-semibold tracking-[0.1em] text-signal-deep uppercase">
              <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" />
              New
            </span>
          ) : null}
        </div>

        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
          <time dateTime={notification.createdAt.toISOString()} title={absolute}>
            {relative}
          </time>
          <span aria-hidden="true">·</span>
          <span>{absolute}</span>
        </p>
      </div>
    </li>
  );
}

export default async function NotificationsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const context = await getWorkspaceContext(slug);
  const [notifications, unreadCount] = await Promise.all([
    listNotifications(context.user.id, context.workspace.id),
    getUnreadNotificationCount(context.user.id, context.workspace.id),
  ]);
  const now = new Date();

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <AutoMarkNotificationsRead
        slug={context.workspace.slug}
        unreadCount={unreadCount}
      />

      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className={`${eyebrowClasses} text-ink-muted`}>Notifications</p>
          <h1 className="mt-2.5 font-display text-[2.4rem] leading-[0.98] font-bold tracking-[-0.045em] text-balance sm:text-[3rem]">
            What needs your eyes.
          </h1>
          <p className="mt-3 max-w-xl text-[0.98rem] leading-relaxed text-ink-soft">
            Updates on the items you wrote in{" "}
            <span className="font-semibold text-ink">
              {context.workspace.name}
            </span>
            . Relay keeps receipts here instead of sending email.
          </p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-ink/15 bg-paper-raised px-3.5 py-2 font-mono text-[0.62rem] font-semibold tracking-[0.1em] text-ink-soft uppercase">
          <Bell className="size-3.5 text-signal-deep" aria-hidden="true" />
          {unreadCount > 0
            ? `${unreadCount} unread`
            : notifications.length > 0
              ? "All caught up"
              : "Inbox empty"}
        </span>
      </header>

      <section
        aria-labelledby="notifications-heading"
        className="mt-8 overflow-hidden rounded-[1.75rem] border border-ink bg-paper-raised shadow-[7px_7px_0_0_var(--color-ink)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-2.5">
            <span
              className="size-2 rounded-full bg-signal"
              aria-hidden="true"
            />
            <h2
              id="notifications-heading"
              className="font-mono text-[0.65rem] font-semibold tracking-[0.16em] text-ink uppercase"
            >
              Inbox
            </h2>
          </div>
          <MarkAllReadButton
            slug={context.workspace.slug}
            unreadCount={unreadCount}
          />
        </div>

        {notifications.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-12 text-center sm:px-7">
            <span
              className="flex size-12 items-center justify-center rounded-2xl border border-ink/10 bg-lime-soft text-forest"
              aria-hidden="true"
            >
              <Bell className="size-5" />
            </span>
            <p className="mt-4 text-sm font-bold">You&apos;re all caught up.</p>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-soft">
              When a teammate acknowledges, resolves, or carries forward
              something you wrote, it will land here.
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-line">
            {notifications.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                slug={context.workspace.slug}
                now={now}
              />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
