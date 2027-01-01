import type { ReactNode } from "react";
import { NotificationBell } from "@/components/app/notification-bell";
import { UserMenu } from "@/components/app/user-menu";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { Logo } from "@/components/brand/logo";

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
  unreadCount: number;
};

function WorkspaceMark({ name }: { name: string }) {
  const letter = name.trim().charAt(0).toUpperCase() || "R";
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-ink/15 bg-lime font-display text-base font-bold text-forest">
      {letter}
    </span>
  );
}

export function AppShell({
  children,
  workspace,
  role,
  user,
  unreadCount,
}: AppShellProps) {
  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-paper-raised/70 lg:flex">
        <div className="flex h-full flex-col p-4">
          <div className="flex items-center justify-between gap-2 px-2 pt-2 pb-5">
            <Logo href="/" />
            <NotificationBell
              slug={workspace.slug}
              unreadCount={unreadCount}
            />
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

          <WorkspaceNav slug={workspace.slug} variant="sidebar" />

          <div className="mt-4 border-t border-line pt-3">
            <UserMenu
              slug={workspace.slug}
              user={user}
              variant="sidebar"
            />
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
            <div className="flex shrink-0 items-center gap-2">
              <NotificationBell
                slug={workspace.slug}
                unreadCount={unreadCount}
              />
              <UserMenu slug={workspace.slug} user={user} variant="mobile" />
            </div>
          </div>
          <WorkspaceNav slug={workspace.slug} variant="mobile" />
        </header>

        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
