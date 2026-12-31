import {
  Activity,
  CheckCheck,
  CircleCheck,
  ClipboardList,
  Eye,
  History,
  MailPlus,
  Plus,
  RotateCcw,
  Sparkles,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import {
  describeActivity,
  type ActivityHandoffRef,
  type ActivityIconKey,
  type ActivityTone,
} from "@/lib/activity-format";
import {
  cn,
  formatDateTime,
  formatRelativeTime,
  getInitials,
} from "@/lib/utils";
import type { ActivityEntry } from "@/server/activity";

const ICONS: Record<ActivityIconKey, LucideIcon> = {
  workspace: Sparkles,
  invite: MailPlus,
  join: UserPlus,
  handoffCreated: ClipboardList,
  handoffCompleted: CheckCheck,
  itemCreated: Plus,
  acknowledged: Eye,
  resolved: CircleCheck,
  reopened: RotateCcw,
  carried: History,
  unknown: Activity,
};

const TONES: Record<ActivityTone, string> = {
  neutral: "border-line bg-paper text-ink-soft",
  positive: "border-forest/20 bg-lime-soft text-forest",
  signal: "border-signal/25 bg-signal-soft text-signal-deep",
  muted: "border-line bg-paper text-ink-muted",
};

export function ActivityItem({
  entry,
  handoffs,
  slug,
  now,
  compact = false,
}: {
  entry: ActivityEntry;
  handoffs: Record<string, ActivityHandoffRef>;
  slug: string;
  now: Date;
  compact?: boolean;
}) {
  const descriptor = describeActivity(
    {
      action: entry.action,
      actorName: entry.actorName,
      metadata: entry.metadata,
      handoffId: entry.handoffId,
    },
    { slug, handoffs },
  );
  const Icon = ICONS[descriptor.icon];
  const displayName = entry.actorName ?? "A former teammate";
  const initials = entry.actorName ? getInitials(entry.actorName) : "?";
  const relative = formatRelativeTime(entry.createdAt, now);
  const absolute = formatDateTime(entry.createdAt);

  return (
    <li
      className={cn(
        "flex items-start gap-3.5",
        compact ? "py-3" : "py-4 sm:gap-4",
      )}
    >
      <span
        aria-hidden="true"
        title={displayName}
        className={cn(
          "mt-0.5 flex shrink-0 items-center justify-center rounded-full border border-ink/10 bg-paper font-mono font-bold text-ink-soft",
          compact ? "size-8 text-[0.55rem]" : "size-9 text-[0.6rem]",
        )}
      >
        {initials}
      </span>

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "leading-relaxed break-words text-ink-soft",
            compact ? "text-[0.82rem]" : "text-sm",
          )}
        >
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

        <p
          className={cn(
            "mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-muted",
            compact ? "text-[0.68rem]" : "text-xs",
          )}
        >
          <span
            className={cn(
              "inline-flex size-4 items-center justify-center rounded-md border",
              TONES[descriptor.tone],
            )}
            aria-hidden="true"
          >
            <Icon className="size-2.5" />
          </span>
          <time dateTime={entry.createdAt.toISOString()} title={absolute}>
            {relative}
          </time>
          <span aria-hidden="true">·</span>
          <span>{absolute}</span>
        </p>
      </div>
    </li>
  );
}
