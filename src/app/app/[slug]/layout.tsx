import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app/app-shell";
import { getUnreadNotificationCount } from "@/server/notifications";
import { getWorkspaceContext } from "@/server/workspace-context";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const context = await getWorkspaceContext(slug);

  return {
    title: {
      default: context.workspace.name,
      template: `%s · ${context.workspace.name}`,
    },
    description: `Private workspace for ${context.workspace.name} on Relay.`,
    robots: { index: false, follow: false },
  };
}

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const context = await getWorkspaceContext(slug);
  const unreadCount = await getUnreadNotificationCount(
    context.user.id,
    context.workspace.id,
  );

  return (
    <AppShell
      workspace={{
        name: context.workspace.name,
        slug: context.workspace.slug,
      }}
      role={context.role}
      user={{ name: context.user.name, email: context.user.email }}
      unreadCount={unreadCount}
    >
      {children}
    </AppShell>
  );
}
