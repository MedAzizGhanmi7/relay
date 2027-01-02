import type { Metadata } from "next";
import { Clock3, ShieldCheck, UserPlus, Users } from "lucide-react";
import { InviteForm } from "@/components/team/invite-form";
import { eyebrowClasses } from "@/components/ui/styles";
import { cn, formatDate, getInitials } from "@/lib/utils";
import { listPendingInvites, listWorkspaceMembers } from "@/server/invites";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Team",
  description:
    "The people in this workspace and single-use invite links for adding teammates.",
};

function expiryLabel(expiresAt: Date): string {
  const days = Math.ceil((expiresAt.getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "Expires today";
  return `Expires in ${days} ${days === 1 ? "day" : "days"}`;
}

export default async function TeamPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const context = await getWorkspaceContext(slug);
  const isOwner = context.role === "owner";

  const [members, pendingInvites] = await Promise.all([
    listWorkspaceMembers(context.workspace.id),
    isOwner ? listPendingInvites(context.workspace.id) : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className={`${eyebrowClasses} text-ink-muted`}>Team</p>
          <h1 className="mt-2.5 font-display text-[2.4rem] leading-[0.98] font-bold tracking-[-0.045em] text-balance sm:text-[3rem]">
            People on your shift.
          </h1>
          <p className="mt-3 max-w-xl text-[0.98rem] leading-relaxed text-ink-soft">
            Everyone here can read and write handoffs for{" "}
            <span className="font-semibold text-ink">
              {context.workspace.name}
            </span>
            .
            {isOwner
              ? " Create a single-use link to bring someone new in."
              : " Only workspace owners can invite new teammates."}
          </p>
        </div>

        <div className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-ink/15 bg-paper-raised px-3.5 py-2 text-xs font-semibold text-ink-soft shadow-[2px_2px_0_0_rgba(22,33,27,0.08)]">
          <Users className="size-3.5 text-forest" aria-hidden="true" />
          {members.length} {members.length === 1 ? "member" : "members"}
        </div>
      </header>

      <div className="mt-8 space-y-6">
        <section
          aria-labelledby="members-heading"
          className="overflow-hidden rounded-[1.75rem] border border-ink bg-paper-raised shadow-[7px_7px_0_0_var(--color-ink)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-5 py-4 sm:px-7">
            <div className="flex items-center gap-2.5">
              <span
                className="size-2 rounded-full bg-signal"
                aria-hidden="true"
              />
              <h2
                id="members-heading"
                className="font-mono text-[0.65rem] font-semibold tracking-[0.16em] text-ink uppercase"
              >
                Members
              </h2>
            </div>
            <span className="rounded-full border border-line bg-paper px-3 py-1 font-mono text-[0.6rem] font-semibold tracking-[0.12em] text-ink-soft uppercase">
              {members.length} total
            </span>
          </div>

          <ul className="divide-y divide-line">
            {members.map((member) => {
              const isYou = member.userId === context.user.id;
              return (
                <li
                  key={member.userId}
                  className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-7"
                >
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                      member.role === "owner"
                        ? "bg-forest text-paper"
                        : "bg-paper-deep text-ink",
                    )}
                    aria-hidden="true"
                  >
                    {getInitials(member.name)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm leading-tight font-bold">
                      <span className="truncate">{member.name}</span>
                      {isYou ? (
                        <span className="rounded-full bg-signal-soft px-2 py-0.5 font-mono text-[0.54rem] font-semibold tracking-[0.1em] text-signal-deep uppercase">
                          You
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1 truncate text-xs text-ink-muted">
                      {member.email}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[0.58rem] font-semibold tracking-[0.1em] uppercase",
                        member.role === "owner"
                          ? "border-forest/20 bg-lime-soft text-forest"
                          : "border-line bg-paper text-ink-soft",
                      )}
                    >
                      {member.role === "owner" ? (
                        <ShieldCheck className="size-3" aria-hidden="true" />
                      ) : null}
                      {member.role === "owner" ? "Owner" : "Member"}
                    </span>
                    <span className="text-[0.7rem] text-ink-muted">
                      Joined {formatDate(member.joinedAt)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {isOwner ? (
          <section
            aria-labelledby="invite-heading"
            className="rounded-[1.75rem] border border-line bg-paper-raised p-5 sm:p-7"
          >
            <div className="flex items-start gap-3">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-signal/20 bg-signal-soft text-signal-deep"
                aria-hidden="true"
              >
                <UserPlus className="size-5" />
              </span>
              <div>
                <h2
                  id="invite-heading"
                  className="font-display text-2xl leading-tight font-bold tracking-[-0.03em]"
                >
                  Invite a teammate
                </h2>
                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-soft">
                  Pick a role, create a link, and copy it. Relay does not send
                  email, so share the link however your team already talks. Each
                  link works once and expires after 7 days.
                </p>
              </div>
            </div>

            <InviteForm slug={context.workspace.slug} />

            <div className="mt-8 border-t border-line pt-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-mono text-[0.65rem] font-semibold tracking-[0.16em] text-ink uppercase">
                  Pending invites
                </h3>
                <span className="font-mono text-[0.62rem] font-semibold tracking-[0.1em] text-ink-muted uppercase">
                  {pendingInvites.length} pending
                </span>
              </div>

              {pendingInvites.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-dashed border-line-strong bg-paper px-4 py-5 text-sm leading-relaxed text-ink-soft">
                  No pending invite links. Links you create show up here until
                  they are accepted or expire; the link itself is only shown
                  once.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {pendingInvites.map((invite) => (
                    <li
                      key={invite.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 font-mono text-[0.58rem] font-semibold tracking-[0.1em] uppercase",
                            invite.role === "owner"
                              ? "border-forest/20 bg-lime-soft text-forest"
                              : "border-line bg-paper-raised text-ink-soft",
                          )}
                        >
                          {invite.role === "owner" ? "Owner" : "Member"}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">
                            Invite from {invite.invitedByName}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            Created {formatDate(invite.createdAt)}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                        <Clock3
                          className="size-3.5 text-forest"
                          aria-hidden="true"
                        />
                        {expiryLabel(invite.expiresAt)} ·{" "}
                        {formatDate(invite.expiresAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : (
          <section className="rounded-[1.75rem] border border-dashed border-line-strong bg-paper p-5 sm:p-6">
            <p className="text-sm leading-relaxed text-ink-soft">
              Ask a workspace owner if someone from your shift still needs
              access. Owners can create single-use invite links from this page.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
