import type { ReactNode } from "react";
import { AppShell } from "@/components/app/app-shell";
import { getWorkspaceContext } from "@/server/workspace-context";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const context = await getWorkspaceContext(slug);

  return (
    <AppShell
      workspace={{
        name: context.workspace.name,
        slug: context.workspace.slug,
      }}
      role={context.role}
      user={{ name: context.user.name, email: context.user.email }}
    >
      {children}
    </AppShell>
  );
}
