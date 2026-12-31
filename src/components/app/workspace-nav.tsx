"use client";

import {
  ArrowUpRight,
  ClipboardList,
  History,
  LayoutDashboard,
  LockKeyhole,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type NavItem = {
  label: string;
  icon: typeof LayoutDashboard;
  /** Path segment after /app/[slug]; empty string for the overview. */
  segment: string;
  enabled: boolean;
};

// Only the routes that exist are real links. Everything else stays visibly
// locked until the day it ships.
const NAV_ITEMS: NavItem[] = [
  { label: "Overview", icon: LayoutDashboard, segment: "", enabled: true },
  {
    label: "Handoffs",
    icon: ClipboardList,
    segment: "/handoffs",
    enabled: false,
  },
  { label: "Activity", icon: History, segment: "/activity", enabled: false },
  { label: "Team", icon: Users, segment: "/team", enabled: true },
  {
    label: "Settings",
    icon: Settings,
    segment: "/settings",
    enabled: false,
  },
];

function useActiveCheck(slug: string) {
  const pathname = usePathname();
  const base = `/app/${slug}`;

  return (segment: string) => {
    const href = `${base}${segment}`;
    if (segment === "") {
      return pathname === base;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };
}

function LockedBadge({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <span className="font-mono text-[0.52rem] tracking-[0.08em] uppercase opacity-70">
        Soon
      </span>
    );
  }

  return (
    <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2 py-0.5 font-mono text-[0.54rem] font-semibold tracking-[0.1em] uppercase">
      <LockKeyhole className="size-2.5" aria-hidden="true" />
      Soon
    </span>
  );
}

export function WorkspaceNav({
  slug,
  variant,
}: {
  slug: string;
  variant: "sidebar" | "mobile";
}) {
  const isActive = useActiveCheck(slug);
  const base = `/app/${slug}`;

  if (variant === "sidebar") {
    return (
      <nav aria-label="Workspace" className="mt-6 flex-1">
        <p className="px-3 pb-2 font-mono text-[0.6rem] font-semibold tracking-[0.16em] text-ink-muted uppercase">
          Your workspace
        </p>
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;

            if (!item.enabled) {
              return (
                <li key={item.label}>
                  <span
                    aria-disabled="true"
                    className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted"
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {item.label}
                    <LockedBadge />
                  </span>
                </li>
              );
            }

            const active = isActive(item.segment);
            return (
              <li key={item.label}>
                <Link
                  href={`${base}${item.segment}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
                    active
                      ? "border border-ink bg-ink text-paper shadow-[2px_2px_0_0_var(--color-signal)]"
                      : "border border-transparent text-ink-soft hover:bg-ink/5 hover:text-ink",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {item.label}
                  <ArrowUpRight
                    className={cn(
                      "ml-auto size-3.5",
                      active ? "text-paper/50" : "text-ink-muted/50",
                    )}
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav
      aria-label="Workspace"
      className="flex gap-1.5 overflow-x-auto border-t border-line/70 px-4 py-2"
    >
      {NAV_ITEMS.map((item) => {
        if (!item.enabled) {
          return (
            <span
              key={item.label}
              aria-disabled="true"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-xs font-medium text-ink-muted"
            >
              {item.label}
              <LockedBadge compact />
            </span>
          );
        }

        const active = isActive(item.segment);
        return (
          <Link
            key={item.label}
            href={`${base}${item.segment}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
              active
                ? "bg-ink text-paper"
                : "border border-line text-ink-soft hover:border-ink hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
