import type { Metadata } from "next";
import { Clock3, ShieldCheck, UserPlus } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { AcceptInviteButton } from "@/components/team/accept-invite-button";
import { ButtonLink } from "@/components/ui/button";
import { eyebrowClasses } from "@/components/ui/styles";
import { getCurrentSession } from "@/lib/session";
import { formatDate } from "@/lib/utils";
import { getInviteByToken, INVITE_TTL_DAYS } from "@/server/invites";
import { getWorkspaceAccess } from "@/server/workspaces";

export const metadata: Metadata = {
  title: "Workspace invite",
  description: "You have been invited to join a team workspace on Relay.",
  robots: { index: false, follow: false },
};

// Invite state changes the moment it is accepted or expires, so never cache it.
export const dynamic = "force-dynamic";

function InviteShell({ children }: { children: ReactNode }) {
  return (
    <div className="bg-grid-paper relative flex min-h-dvh flex-col overflow-hidden">
      <div
        className="pointer-events-none absolute -top-40 -right-32 size-[34rem] rounded-full opacity-40 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(242,90,43,0.35) 0%, transparent 68%)",
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-40 -left-32 size-[30rem] rounded-full opacity-30 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(201,241,108,0.55) 0%, transparent 68%)",
        }}
        aria-hidden="true"
      />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
        <Logo href="/" />
        <span className="rounded-full border border-line-strong/70 bg-paper-raised/80 px-3 py-1.5 font-mono text-[0.64rem] font-semibold tracking-[0.14em] text-ink-soft uppercase">
          Team invite
        </span>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 items-center px-5 py-8 sm:px-8">
        <div className="w-full">{children}</div>
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-6 text-xs text-ink-muted sm:px-8">
        Relay · Shift handoffs without the gaps
      </footer>
    </div>
  );
}

function InviteCard({ children }: { children: ReactNode }) {
  return (
    <section className="animate-rise relative rounded-[1.75rem] border border-ink bg-paper-raised p-6 shadow-[8px_8px_0_0_var(--color-ink)] sm:p-8">
      {children}
    </section>
  );
}

function WorkspaceHeader({
  workspaceName,
  roleLabel,
}: {
  workspaceName: string;
  roleLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span
        className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-ink/15 bg-lime font-display text-xl font-bold text-forest"
        aria-hidden="true"
      >
        {workspaceName.trim().charAt(0).toUpperCase() || "R"}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1 font-mono text-[0.62rem] font-semibold tracking-[0.1em] text-ink-soft uppercase">
        <ShieldCheck className="size-3.5 text-forest" aria-hidden="true" />
        {roleLabel} access
      </span>
    </div>
  );
}

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await getInviteByToken(token);

  if (!invite) {
    notFound();
  }

  const isAccepted = invite.status === "accepted";
  const isExpired = invite.status === "expired";
  const roleLabel = invite.role === "owner" ? "Owner" : "Member";
  const expiresLabel = formatDate(invite.expiresAt, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  if (isAccepted) {
    return (
      <InviteShell>
        <InviteCard>
          <p className={`${eyebrowClasses} text-ink-muted`}>Invite link</p>
          <h1 className="mt-3 font-display text-[2.1rem] leading-[1.02] font-bold tracking-[-0.04em] text-balance sm:text-[2.45rem]">
            This invite has already been used.
          </h1>
          <p className="mt-3 text-[0.98rem] leading-relaxed text-ink-soft">
            Invite links work once. If you still need access to{" "}
            <span className="font-semibold text-ink">
              {invite.workspace.name}
            </span>
            , ask a workspace owner for a new link.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/sign-in" size="lg">
              Sign in to Relay
            </ButtonLink>
            <ButtonLink href="/" variant="outline" size="lg">
              Back to home
            </ButtonLink>
          </div>
        </InviteCard>
      </InviteShell>
    );
  }

  if (isExpired) {
    return (
      <InviteShell>
        <InviteCard>
          <p className={`${eyebrowClasses} text-signal-deep`}>
            Invite expired
          </p>
          <h1 className="mt-3 font-display text-[2.1rem] leading-[1.02] font-bold tracking-[-0.04em] text-balance sm:text-[2.45rem]">
            This invite link has expired.
          </h1>
          <p className="mt-3 text-[0.98rem] leading-relaxed text-ink-soft">
            Invite links stay valid for {INVITE_TTL_DAYS} days. Ask{" "}
            <span className="font-semibold text-ink">
              {invite.inviterName}
            </span>{" "}
            for a fresh link to join{" "}
            <span className="font-semibold text-ink">
              {invite.workspace.name}
            </span>
            .
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/sign-in" size="lg">
              Sign in to Relay
            </ButtonLink>
            <ButtonLink href="/" variant="outline" size="lg">
              Back to home
            </ButtonLink>
          </div>
        </InviteCard>
      </InviteShell>
    );
  }

  const session = await getCurrentSession();
  if (!session) {
    redirect(`/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`);
  }

  const existingAccess = await getWorkspaceAccess(
    session.user.id,
    invite.workspace.slug,
  );

  if (existingAccess) {
    return (
      <InviteShell>
        <InviteCard>
          <WorkspaceHeader
            workspaceName={invite.workspace.name}
            roleLabel={existingAccess.role === "owner" ? "Owner" : "Member"}
          />
          <p className={`${eyebrowClasses} mt-6 text-ink-muted`}>Team invite</p>
          <h1 className="mt-3 font-display text-[2.1rem] leading-[1.02] font-bold tracking-[-0.04em] text-balance sm:text-[2.45rem]">
            You are already on this team.
          </h1>
          <p className="mt-3 text-[0.98rem] leading-relaxed text-ink-soft">
            You are already a member of{" "}
            <span className="font-semibold text-ink">
              {invite.workspace.name}
            </span>
            , so there is nothing else to accept.
          </p>
          <div className="mt-7">
            <ButtonLink
              href={`/app/${invite.workspace.slug}`}
              size="lg"
              className="w-full"
            >
              Open workspace
            </ButtonLink>
          </div>
        </InviteCard>
      </InviteShell>
    );
  }

  return (
    <InviteShell>
      <InviteCard>
        <WorkspaceHeader
          workspaceName={invite.workspace.name}
          roleLabel={roleLabel}
        />

        <p className={`${eyebrowClasses} mt-6 text-signal-deep`}>
          You are invited
        </p>
        <h1 className="mt-3 font-display text-[2.1rem] leading-[1.02] font-bold tracking-[-0.04em] text-balance sm:text-[2.45rem]">
          Join {invite.workspace.name}
        </h1>
        <p className="mt-3 text-[0.98rem] leading-relaxed text-ink-soft">
          <span className="font-semibold text-ink">{invite.inviterName}</span>{" "}
          invited you to join this workspace as{" "}
          {invite.role === "owner" ? "an owner" : "a member"}.
        </p>

        <dl className="mt-6 space-y-3 rounded-2xl border border-line bg-paper p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-2 text-ink-soft">
              <UserPlus className="size-4 text-forest" aria-hidden="true" />
              Your role
            </dt>
            <dd className="font-semibold text-ink">{roleLabel}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-2 text-ink-soft">
              <Clock3 className="size-4 text-forest" aria-hidden="true" />
              Link expires
            </dt>
            <dd className="font-semibold text-ink">{expiresLabel}</dd>
          </div>
        </dl>

        <p className="mt-3 text-xs leading-relaxed text-ink-muted">
          {invite.role === "owner"
            ? "Owners can invite teammates and manage this workspace."
            : "Members can read and write handoffs for this workspace."}{" "}
          Invite links are single-use.
        </p>

        <AcceptInviteButton token={token} />

        <p className="mt-5 border-t border-line pt-4 text-xs text-ink-muted">
          Signed in as {session.user.email}
        </p>
      </InviteCard>
    </InviteShell>
  );
}
