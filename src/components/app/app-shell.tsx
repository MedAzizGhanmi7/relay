import {
  ArrowUpRight,
  ClipboardList,
  History,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions/auth";
import { Logo } from "@/components/brand/logo";
import { cn, getInitials } from "@/lib/utils";

type AppShellProps = {
  children: ReactNode;
  workspace: {
    name: string;
    slug: string;
  };
  role: "owner" | "member";
  user: {
    name: string;
    email: string;
  };
};

const navItems = [
  { label: "Overview", icon: LayoutDashboard, active: true },
  { label: "Handoffs", icon: ClipboardList, active: false },
  { label: "Activity", icon: History, active: false },
  { label: "Team", icon: Users, active: false },
  { label: "Settings", icon: Settings, active: false },
] as const;

function WorkspaceMark({ name }: { name: string }) {
  const letter = name.trim().charAt(0).toUpperCase() || "R";
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-ink/15 bg-lime font-display text-base font-bold text-forest">
      {letter}
    </span>
  );
}

function SignOutButton({
  variant = "sidebar",
}: {
  variant?: "sidebar" | "mobile";
}) {
  if (variant === "mobile") {
    return (
      <form action={signOutAction}>
        <button
          type="submit"
          aria-label="Sign out"
          className="inline-flex size-10 items-center justify-center rounded-full border border-line bg-paper-raised text-ink-soft transition-colors hover:border-ink hover:text-ink"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      </form>
    );
  }

  return (
    <form action={signOutAction}>
      <button
        type="submit"
        className="inline-flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
      >
        <LogOut className="size-4" aria-hidden="true" />
        Sign out
      </button>
    </form>
  );
}

export function AppShell({
  children,
  workspace,
  role,
  user,
}: AppShellProps) {
  const initials = getInitials(user.name);

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-paper-raised/70 lg:flex">
        <div className="flex h-full flex-col p-4">
          <div className="px-2 pt-2 pb-5">
            <Logo href="/" />
          </div>

          <div className="rounded-2xl border border-line bg-paper p-3">
            <p className="px-1 font-mono text-[0.6rem] font-semibold tracking-[0.16em] text-ink-muted uppercase">
              Workspace
            </p>
            <div className="mt-2 flex items-center gap-3">
              <WorkspaceMark name={workspace.name} />
              <div className="min-w-0">
                <p className="truncate text-sm leading-tight font-bold">
                  {workspace.name}
                </p>
                <p className="mt-0.5 font-mono text-[0.6rem] font-medium tracking-[0.12em] text-ink-muted uppercase">
                  {role === "owner" ? "Owner" : "Member"}
                </p>
              </div>
            </div>
          </div>

          <nav aria-label="Workspace" className="mt-6 flex-1">
            <p className="px-3 pb-2 font-mono text-[0.6rem] font-semibold tracking-[0.16em] text-ink-muted uppercase">
              Your workspace
            </p>
            <ul className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                if (item.active) {
                  return (
                    <li key={item.label}>
                      <Link
                        href={`/app/${workspace.slug}`}
                        aria-current="page"
                        className="flex items-center gap-3 rounded-xl border border-ink bg-ink px-3 py-2.5 text-sm font-semibold text-paper shadow-[2px_2px_0_0_var(--color-signal)]"
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        {item.label}
                        <ArrowUpRight
                          className="ml-auto size-3.5 text-paper/50"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  );
                }

                return (
                  <li key={item.label}>
                    <span
                      aria-disabled="true"
                      className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted"
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      {item.label}
                      <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2 py-0.5 font-mono text-[0.54rem] font-semibold tracking-[0.1em] uppercase">
                        <LockKeyhole className="size-2.5" aria-hidden="true" />
                        Soon
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="mt-4 border-t border-line pt-3">
            <div className="flex items-center gap-3 px-2 pb-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-forest text-xs font-bold text-paper">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm leading-tight font-bold">
                  {user.name}
                </p>
                <p className="mt-0.5 truncate text-xs text-ink-muted">
                  {user.email}
                </p>
              </div>
            </div>
            <SignOutButton />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Logo href="/" wordmark={false} />
              <span className="h-5 w-px bg-line" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-sm leading-tight font-bold">
                  {workspace.name}
                </p>
                <p className="font-mono text-[0.56rem] font-semibold tracking-[0.14em] text-ink-muted uppercase">
                  {role === "owner" ? "Owner" : "Member"}
                </p>
              </div>
            </div>
            <SignOutButton variant="mobile" />
          </div>
          <nav
            aria-label="Workspace"
            className="flex gap-1.5 overflow-x-auto border-t border-line/70 px-4 py-2"
          >
            <Link
              href={`/app/${workspace.slug}`}
              aria-current="page"
              className="shrink-0 rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-paper"
            >
              Overview
            </Link>
            {navItems.slice(1).map((item) => (
              <span
                key={item.label}
                aria-disabled="true"
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-xs font-medium text-ink-muted",
                )}
              >
                {item.label}
                <span className="font-mono text-[0.52rem] tracking-[0.08em] uppercase opacity-70">
                  Soon
                </span>
              </span>
            ))}
          </nav>
        </header>

        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
