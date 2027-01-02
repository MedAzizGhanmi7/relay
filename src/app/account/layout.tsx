import type { Metadata } from "next";
import { ArrowLeft, LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions/auth";
import { Logo } from "@/components/brand/logo";
import { Button, ButtonLink } from "@/components/ui/button";
import { requireUser } from "@/lib/session";
import { getWorkspacesForUser } from "@/server/workspaces";

export const metadata: Metadata = {
  title: "Account",
  description:
    "Update your display name, change your password, and manage your Relay sessions.",
  robots: { index: false, follow: false },
};

export default async function AccountLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireUser();
  const workspaces = await getWorkspacesForUser(session.user.id);
  const workspace = workspaces[0];

  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-line bg-paper-raised/70">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Logo href={workspace ? `/app/${workspace.slug}` : "/"} />

          <div className="flex items-center gap-2">
            {workspace ? (
              <ButtonLink
                href={`/app/${workspace.slug}`}
                variant="ghost"
                size="sm"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back to workspace
              </ButtonLink>
            ) : (
              <ButtonLink href="/onboarding" variant="ghost" size="sm">
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Set up a workspace
              </ButtonLink>
            )}
            <form action={signOutAction}>
              <Button type="submit" variant="outline" size="sm">
                <LogOut className="size-3.5" aria-hidden="true" />
                Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8 lg:py-10">
        {children}
      </main>
    </div>
  );
}
