"use client";

import {
  ArrowUpRight,
  ClipboardList,
  History,
  LayoutDashboard,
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
};

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", icon: LayoutDashboard, segment: "" },
  { label: "Handoffs", icon: ClipboardList, segment: "/handoffs" },
  { label: "Activity", icon: History, segment: "/activity" },
  { label: "Team", icon: Users, segment: "/team" },
  { label: "Settings", icon: Settings, segment: "/settings" },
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
