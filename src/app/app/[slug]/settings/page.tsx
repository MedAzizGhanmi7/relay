import type { Metadata } from "next";
import {
  CalendarDays,
  Link2,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { PendingInvitesManager } from "@/components/settings/pending-invites-manager";
import { RenameWorkspaceForm } from "@/components/settings/rename-workspace-form";
import { ButtonLink } from "@/components/ui/button";
import { eyebrowClasses } from "@/components/ui/styles";
import { formatDate } from "@/lib/utils";
import { listPendingInvites } from "@/server/invites";
import { getWorkspaceContext } from "@/server/workspace-context";
import { getWorkspaceMemberCount } from "@/server/workspaces";

export const metadata: Metadata = {
  title: "Settings",
  description:
    "Workspace details, rename controls, and pending invite links for owners.",
};

function pendingExpiryLabel(expiresAt: Date, now: Date): string {
  const days = Math.ceil((expiresAt.getTime() - now.getTime()) / 86_400_000);
  if (days <= 0) return "Expires today";
  return `Expires in ${days} ${days === 1 ? "day" : "days"}`;
}

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const context = await getWorkspaceContext(slug);
  const isOwner = context.role === "owner";

  const [memberCount, pendingInvites] = await Promise.all([
    getWorkspaceMemberCount(context.workspace.id),
    isOwner ? listPendingInvites(context.workspace.id) : Promise.resolve([]),
  ]);
  const now = new Date();
  const invites = pendingInvites.map((invite) => ({
    id: invite.id,
    role: invite.role,
    invitedByName: invite.invitedByName,
    createdAtLabel: formatDate(invite.createdAt),
    expiryLabel: pendingExpiryLabel(invite.expiresAt, now),
    expiresAtLabel: formatDate(invite.expiresAt),
  }));

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className={`${eyebrowClasses} text-ink-muted`}>Settings</p>
          <h1 className="mt-2.5 font-display text-[2.4rem] leading-[0.98] font-bold tracking-[-0.045em] text-balance sm:text-[3rem]">
            Workspace settings.
          </h1>
          <p className="mt-3 max-w-xl text-[0.98rem] leading-relaxed text-ink-soft">
            The details behind{" "}
            <span className="font-semibold text-ink">
              {context.workspace.name}
            </span>
            .{" "}
            {isOwner
              ? "As an owner you can rename the workspace and manage pending invite links."
              : "Only workspace owners can rename the workspace or manage invite links."}
          </p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-ink/15 bg-paper-raised px-3.5 py-2 font-mono text-[0.62rem] font-semibold tracking-[0.1em] text-ink-soft uppercase">
          <Settings className="size-3.5 text-signal-deep" aria-hidden="true" />
          {isOwner ? "Owner access" : "Member access"}
        </span>
      </header>

      <div className="mt-8 space-y-6">
        <section
          aria-labelledby="workspace-details-heading"
          className="overflow-hidden rounded-[1.75rem] border border-ink bg-paper-raised shadow-[7px_7px_0_0_var(--color-ink)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-5 py-4 sm:px-7">
            <div className="flex items-center gap-2.5">
              <span
                className="size-2 rounded-full bg-signal"
                aria-hidden="true"
              />
              <h2
                id="workspace-details-heading"
                className="font-mono text-[0.65rem] font-semibold tracking-[0.16em] text-ink uppercase"
              >
                Workspace details
              </h2>
            </div>
            <span className="rounded-full border border-line bg-paper px-3 py-1 font-mono text-[0.6rem] font-semibold tracking-[0.12em] text-ink-soft uppercase">
              Visible to members
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2">
            <div className="bg-paper-raised px-5 py-4 sm:px-7">
              <dt className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <Settings className="size-3.5" aria-hidden="true" />
                Workspace name
              </dt>
              <dd className="mt-1.5 text-base font-bold break-words text-ink">
                {context.workspace.name}
              </dd>
            </div>

            <div className="bg-paper-raised px-5 py-4 sm:px-7">
              <dt className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <Link2 className="size-3.5" aria-hidden="true" />
                Workspace link
              </dt>
              <dd className="mt-1.5 truncate font-mono text-sm font-semibold text-ink">
                /app/{context.workspace.slug}
              </dd>
            </div>

            <div className="bg-paper-raised px-5 py-4 sm:px-7">
              <dt className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Your role
              </dt>
              <dd className="mt-1.5 text-base font-bold text-ink">
                {isOwner ? "Owner" : "Member"}
              </dd>
            </div>

            <div className="bg-paper-raised px-5 py-4 sm:px-7">
              <dt className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <Users className="size-3.5" aria-hidden="true" />
                Team
              </dt>
              <dd className="mt-1.5 text-base font-bold text-ink">
                {memberCount} {memberCount === 1 ? "member" : "members"}
              </dd>
            </div>

            <div className="bg-paper-raised px-5 py-4 sm:col-span-2 sm:px-7">
              <dt className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                Created
              </dt>
              <dd className="mt-1.5 text-base font-bold text-ink">
                {formatDate(context.workspace.createdAt)}
              </dd>
            </div>
          </dl>
        </section>

        {isOwner ? (
          <>
            <section
              aria-labelledby="rename-workspace-heading"
              className="rounded-[1.75rem] border border-line bg-paper-raised p-5 sm:p-7"
            >
              <div className="flex items-start gap-3">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-signal/20 bg-signal-soft text-signal-deep"
                  aria-hidden="true"
                >
                  <Settings className="size-5" />
                </span>
                <div>
                  <h2
                    id="rename-workspace-heading"
                    className="font-display text-2xl leading-tight font-bold tracking-[-0.03em]"
                  >
                    Rename the workspace
                  </h2>
                  <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-soft">
                    Update the name your team sees in the sidebar, page titles,
                    and activity log. The workspace link stays the same so
                    shared URLs do not break.
                  </p>
                </div>
              </div>

              <RenameWorkspaceForm
                slug={context.workspace.slug}
                currentName={context.workspace.name}
              />
            </section>

            <section
              aria-labelledby="manage-invites-heading"
              className="rounded-[1.75rem] border border-line bg-paper-raised p-5 sm:p-7"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span
                    className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-forest/15 bg-lime-soft text-forest"
                    aria-hidden="true"
                  >
                    <UserPlus className="size-5" />
                  </span>
                  <div>
                    <h2
                      id="manage-invites-heading"
                      className="font-display text-2xl leading-tight font-bold tracking-[-0.03em]"
                    >
                      Pending invite links
                    </h2>
                    <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-soft">
                      Replace a link with a fresh token, or revoke it so it
                      stops working immediately. Old links die the moment you
                      rotate or revoke them.
                    </p>
                  </div>
                </div>

                <ButtonLink
                  href={`/app/${context.workspace.slug}/team`}
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                >
                  <UserPlus className="size-3.5" aria-hidden="true" />
                  Create invite
                </ButtonLink>
              </div>

              <div className="mt-6 border-t border-line pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-mono text-[0.65rem] font-semibold tracking-[0.16em] text-ink uppercase">
                    Active links
                  </h3>
                  <span className="font-mono text-[0.62rem] font-semibold tracking-[0.1em] text-ink-muted uppercase">
                    {invites.length} pending
                  </span>
                </div>

                <PendingInvitesManager
                  slug={context.workspace.slug}
                  invites={invites}
                />
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
