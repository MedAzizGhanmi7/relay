import { cn } from "@/lib/utils";

export const PRIORITY_LABELS = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
} as const;

export type Priority = keyof typeof PRIORITY_LABELS;

export const ITEM_STATUS_LABELS = {
  open: "Open",
  acknowledged: "Acknowledged",
  resolved: "Resolved",
  carried_forward: "Carried forward",
} as const;

export type ItemStatus = keyof typeof ITEM_STATUS_LABELS;

const priorityClasses: Record<Priority, string> = {
  low: "border-line bg-paper text-ink-soft",
  medium: "border-forest/20 bg-lime-soft text-forest",
  high: "border-signal/25 bg-signal-soft text-signal-deep",
  urgent: "border-danger/25 bg-danger-soft text-danger",
};

const itemStatusClasses: Record<ItemStatus, string> = {
  open: "border-signal/25 bg-signal-soft text-signal-deep",
  acknowledged: "border-forest/20 bg-lime-soft text-forest",
  resolved: "border-forest bg-forest text-lime",
  carried_forward: "border-line-strong bg-paper-deep text-ink-soft",
};

const chipBase =
  "inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[0.58rem] font-semibold tracking-[0.1em] uppercase";

export function PriorityChip({
  priority,
  className,
}: {
  priority: Priority;
  className?: string;
}) {
  return (
    <span className={cn(chipBase, priorityClasses[priority], className)}>
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

export function ItemStatusChip({
  status,
  className,
}: {
  status: ItemStatus;
  className?: string;
}) {
  return (
    <span className={cn(chipBase, itemStatusClasses[status], className)}>
      {ITEM_STATUS_LABELS[status]}
    </span>
  );
}

export function HandoffStatusBadge({ status }: { status: "active" | "completed" }) {
  return (
    <span
      className={cn(
        chipBase,
        status === "active"
          ? "border-forest/20 bg-lime-soft text-forest"
          : "border-line bg-paper text-ink-soft",
      )}
    >
      <span
        className={cn(
          "mr-1.5 size-1.5 rounded-full",
          status === "active" ? "bg-signal" : "bg-ink-muted",
        )}
        aria-hidden="true"
      />
      {status === "active" ? "Active" : "Completed"}
    </span>
  );
}
