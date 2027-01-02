import type { Metadata } from "next";
import {
  ArrowRight,
  Check,
  Circle,
  ClipboardList,
  Inbox,
  PenLine,
  Plus,
  RotateCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { ActivityItem } from "@/components/activity/activity-item";
import { ButtonLink } from "@/components/ui/button";
import { eyebrowClasses } from "@/components/ui/styles";
import { cn, formatDate, getFirstName } from "@/lib/utils";
import { listActivity } from "@/server/activity";
import { getActiveHandoff } from "@/server/handoffs";
import { getWorkspaceContext } from "@/server/workspace-context";
import { getWorkspaceMemberCount } from "@/server/workspaces";

// The layout's title template only applies to child route segments, not to
// this page in the same segment, so the overview builds its own title.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const context = await getWorkspaceContext(slug);

  return {
    title: { absolute: `Workspace overview · ${context.workspace.name}` },
    description: `The active handoff, open items, and recent activity for ${context.workspace.name}.`,
  };
}

const handoffSteps = [
  {
    number: "01",
    title: "Outgoing shift writes it",
    description: "Open items, owners, priority, and a due time when it matters.",
    icon: PenLine,
  },
  {
    number: "02",
    title: "Incoming shift acknowledges",
    description: "Each item gets a receipt: who has seen it, and when.",
    icon: Check,
  },
  {
    number: "03",
    title: "Open items carry forward",
    description: "Unresolved work moves to the next handoff automatically.",
    icon: RotateCw,
  },
] as const;

export default async function WorkspaceOverviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const context = await getWorkspaceContext(slug);
  const [memberCount, activeHandoff, recentActivity] = await Promise.all([
    getWorkspaceMemberCount(context.workspace.id),
    getActiveHandoff(context.workspace.id),
    listActivity(context.workspace.id, { page: 1, pageSize: 5 }),
  ]);
  const now = new Date();

  const firstName = getFirstName(context.user.name);
  const roleLabel = context.role === "owner" ? "Owner" : "Member";
  const memberLabel = `${memberCount} ${memberCount === 1 ? "member" : "members"}`;
  const createdLabel = formatDate(context.workspace.createdAt);

  const hasTeam = memberCount > 1;
  const hasHandoff = activeHandoff !== null;
  const unresolvedCount = activeHandoff
    ? activeHandoff.counts.open + activeHandoff.counts.acknowledged
    : 0;

  const setupSteps = [
    {
      title: "Create your account",
      description: "You are signed in with a secure session.",
      state: "done",
    },
    {
      title: "Set up your workspace",
      description: `${context.workspace.name} is live with you as ${roleLabel.toLowerCase()}.`,
      state: "done",
    },
    {
      title: "Invite your team",
      description: hasTeam
        ? `${memberLabel} on the team — invites live on the Team page.`
        : "Single-use invite links for the other side of the shift.",
      state: hasTeam ? "done" : "next",
    },
    {
      title: "Run your first handoff",
      description: activeHandoff
        ? `#${activeHandoff.sequence} ${activeHandoff.title} is active with ${unresolvedCount} unresolved ${unresolvedCount === 1 ? "item" : "items"}.`
        : "Write open items and watch the receipts come in.",
      state: hasHandoff ? "done" : "next",
    },
  ] as const;
  const completedSteps = setupSteps.filter(
    (step) => step.state === "done",
  ).length;
  const progressPercent = Math.round(
    (completedSteps / setupSteps.length) * 100,
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className={`${eyebrowClasses} text-ink-muted`}>
            Workspace overview
          </p>
          <h1 className="mt-2.5 font-display text-[2.4rem] leading-[0.98] font-bold tracking-[-0.045em] text-balance sm:text-[3rem]">
            Welcome, {firstName}.
          </h1>
          <p className="mt-3 max-w-xl text-[0.98rem] leading-relaxed text-ink-soft">
            Your workspace is live. Everything your team needs to hand off a
            shift cleanly will live right here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ButtonLink
            href={`/app/${context.workspace.slug}/handoffs/new`}
            size="md"
            className="shrink-0"
          >
            <Plus className="size-4" aria-hidden="true" />
            New handoff
          </ButtonLink>
          <div className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-ink/15 bg-paper-raised px-3.5 py-2 text-xs font-semibold text-ink-soft shadow-[2px_2px_0_0_rgba(22,33,27,0.08)]">
            <span
              className="animate-soft-pulse size-2 rounded-full bg-signal"
              aria-hidden="true"
            />
            Workspace live
          </div>
        </div>
      </header>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <section
          aria-labelledby="active-handoff-heading"
          className="overflow-hidden rounded-[1.75rem] border border-ink bg-paper-raised shadow-[7px_7px_0_0_var(--color-ink)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-5 py-4 sm:px-7">
            <div className="flex items-center gap-2.5">
              <span
                className="size-2 rounded-full bg-signal"
                aria-hidden="true"
              />
              <span className="font-mono text-[0.65rem] font-semibold tracking-[0.16em] text-ink uppercase">
                Active handoff
              </span>
            </div>
            <span className="rounded-full border border-line bg-paper px-3 py-1 font-mono text-[0.6rem] font-semibold tracking-[0.12em] text-ink-soft uppercase">
              {activeHandoff
                ? `#${activeHandoff.sequence} · ${activeHandoff.counts.total} ${activeHandoff.counts.total === 1 ? "item" : "items"}`
                : "None yet"}
            </span>
          </div>

          <div className="px-5 py-7 sm:px-7 sm:py-9">
            {activeHandoff ? (
              <>
                <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="max-w-xl">
                    <p className="font-mono text-[0.62rem] font-semibold tracking-[0.14em] text-ink-muted uppercase">
                      Handoff #{activeHandoff.sequence} · Started{" "}
                      {formatDate(activeHandoff.createdAt)}
                    </p>
                    <h2
                      id="active-handoff-heading"
                      className="mt-2 font-display text-[2rem] leading-[1.02] font-bold tracking-[-0.04em] break-words text-balance sm:text-[2.35rem]"
                    >
                      {activeHandoff.title}
                    </h2>
                    <p className="mt-3 text-[0.97rem] leading-relaxed text-ink-soft">
                      {activeHandoff.summary ??
                        "No summary was added for this handoff."}
                    </p>
                  </div>
                  <span
                    className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-ink/10 bg-lime-soft text-forest"
                    aria-hidden="true"
                  >
                    <ClipboardList className="size-6" />
                  </span>
                </div>

                <div
                  role="group"
                  className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3"
                  aria-label="Active handoff item counts"
                >
                  {[
                    {
                      short: "Open",
                      value: activeHandoff.counts.open,
                    },
                    {
                      short: "Acknowledged",
                      value: activeHandoff.counts.acknowledged,
                    },
                    {
                      short: "Resolved",
                      value: activeHandoff.counts.resolved,
                    },
                  ].map((item) => (
                    <div
                      key={item.short}
                      role="group"
                      aria-label={`${item.short}: ${item.value}`}
                      className="rounded-2xl border border-line bg-paper p-4"
                    >
                      <dl>
                        <dt className="font-mono text-[0.6rem] font-semibold tracking-[0.12em] text-ink-muted uppercase">
                          {item.short}
                        </dt>
                        <dd className="mt-1.5 font-display text-3xl leading-none font-bold">
                          {item.value}
                        </dd>
                      </dl>
                    </div>
                  ))}
                </div>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <ButtonLink
                    href={`/app/${context.workspace.slug}/handoffs/${activeHandoff.id}`}
                    variant="dark"
                    size="lg"
                  >
                    Open handoff
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </ButtonLink>
                  <ButtonLink
                    href={`/app/${context.workspace.slug}/handoffs/new`}
                    variant="outline"
                    size="lg"
                  >
                    Start next handoff
                  </ButtonLink>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="max-w-lg">
                    <h2
                      id="active-handoff-heading"
                      className="font-display text-[2rem] leading-[1.02] font-bold tracking-[-0.04em] text-balance sm:text-[2.35rem]"
                    >
                      Your handoff board is clear.
                    </h2>
                    <p className="mt-3 text-[0.97rem] leading-relaxed text-ink-soft">
                      No active handoff yet. Once your crew writes one, every
                      open item will appear here with an owner, priority, and a
                      receipt.
                    </p>
                    <ButtonLink
                      href={`/app/${context.workspace.slug}/handoffs/new`}
                      variant="dark"
                      size="md"
                      className="mt-5"
                    >
                      Write the first handoff
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </ButtonLink>
                  </div>
                  <span
                    className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-ink/10 bg-lime-soft text-forest"
                    aria-hidden="true"
                  >
                    <Inbox className="size-6" />
                  </span>
                </div>

                <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-3">
                  {handoffSteps.map((step) => {
                    const Icon = step.icon;
                    return (
                      <div
                        key={step.number}
                        className="rounded-2xl border border-line bg-paper p-4"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[0.62rem] font-semibold tracking-[0.16em] text-ink-muted">
                            {step.number}
                          </span>
                          <Icon
                            className="size-4 text-signal-deep"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="mt-4 text-sm leading-tight font-bold">
                          {step.title}
                        </p>
                        <p className="mt-1.5 text-[0.82rem] leading-relaxed text-ink-soft">
                          {step.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-dashed border-line-strong bg-paper p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-signal/20 bg-signal-soft text-signal-deep"
                  aria-hidden="true"
                >
                  <Users className="size-4" />
                </span>
                <div>
                  <p className="text-sm leading-snug font-bold">
                    {hasTeam
                      ? "Your team is on board."
                      : "Bring the other shift on board."}
                  </p>
                  <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">
                    {hasTeam
                      ? "Invite links and member roles are ready whenever someone new joins."
                      : "Create a single-use invite link on the Team page so the incoming shift can sign in too."}
                  </p>
                </div>
              </div>
              <ButtonLink
                href={`/app/${context.workspace.slug}/team`}
                variant="outline"
                size="sm"
                className="self-start sm:self-center"
              >
                {hasTeam ? "Open Team" : "Invite your team"}
                <ArrowRight className="size-4" aria-hidden="true" />
              </ButtonLink>
            </div>
          </div>
        </section>

        <div className="space-y-6">
          <section
            aria-labelledby="getting-started-heading"
            className="rounded-[1.75rem] border border-line bg-paper-raised p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="getting-started-heading"
                className="font-display text-xl font-bold tracking-[-0.03em]"
              >
                Getting started
              </h2>
              <span className="font-mono text-[0.62rem] font-semibold tracking-[0.12em] text-ink-muted uppercase">
                {completedSteps} of {setupSteps.length}
              </span>
            </div>

            <div
              className="mt-4 h-1.5 overflow-hidden rounded-full bg-paper-deep"
              role="progressbar"
              aria-label="Workspace setup progress"
              aria-valuemin={0}
              aria-valuemax={setupSteps.length}
              aria-valuenow={completedSteps}
            >
              <div
                className="h-full rounded-full bg-signal"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <ol className="mt-4 space-y-1">
              {setupSteps.map((step, index) => {
                const isDone = step.state === "done";
                return (
                  <li
                    key={step.title}
                    className="flex items-start gap-3 rounded-xl px-1 py-2.5"
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border",
                        isDone
                          ? "border-forest bg-forest text-lime"
                          : "border-line-strong bg-paper text-ink-muted",
                      )}
                    >
                      {isDone ? (
                        <Check className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Circle className="size-2.5 fill-current" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className={cn(
                            "text-sm leading-tight font-bold",
                            !isDone && "text-ink-soft",
                          )}
                        >
                          {step.title}
                        </p>
                        {step.state === "next" ? (
                          <span className="rounded-full bg-signal-soft px-2 py-0.5 font-mono text-[0.54rem] font-semibold tracking-[0.1em] text-signal-deep uppercase">
                            Up next
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[0.8rem] leading-relaxed text-ink-muted">
                        {step.description}
                      </p>
                    </div>
                    <span className="sr-only">
                      Step {index + 1}:{" "}
                      {isDone ? "complete" : "not complete"}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section
            aria-labelledby="recent-activity-heading"
            className="rounded-[1.75rem] border border-line bg-paper-raised p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="recent-activity-heading"
                className="font-display text-xl font-bold tracking-[-0.03em]"
              >
                Recent activity
              </h2>
              <ButtonLink
                href={`/app/${context.workspace.slug}/activity`}
                variant="ghost"
                size="sm"
                className="-mr-3"
              >
                View all
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </ButtonLink>
            </div>

            {recentActivity.items.length === 0 ? (
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                Nothing has happened yet. Workspace events and handoff updates
                will appear here as your team works.
              </p>
            ) : (
              <ol className="mt-2 divide-y divide-line">
                {recentActivity.items.map((entry) => (
                  <ActivityItem
                    key={entry.id}
                    entry={entry}
                    handoffs={recentActivity.handoffs}
                    slug={context.workspace.slug}
                    now={now}
                    compact
                  />
                ))}
              </ol>
            )}
          </section>

          <section
            aria-labelledby="workspace-details-heading"
            className="paper-noise relative overflow-hidden rounded-[1.75rem] border border-forest-deep bg-forest-deep p-5 text-paper sm:p-6"
          >
            <div
              className="bg-grid-dark pointer-events-none absolute inset-0"
              aria-hidden="true"
            />
            <div className="relative z-10">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-lime font-display text-lg font-bold text-forest">
                  {context.workspace.name.trim().charAt(0).toUpperCase() || "R"}
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-[0.58rem] font-semibold tracking-[0.16em] text-paper/70 uppercase">
                    Your workspace
                  </p>
                  <h2
                    id="workspace-details-heading"
                    className="truncate font-display text-xl leading-tight font-bold tracking-[-0.03em]"
                  >
                    {context.workspace.name}
                  </h2>
                </div>
              </div>

              <dl className="mt-5 space-y-3 border-t border-paper/10 pt-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-paper/70">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    Your role
                  </dt>
                  <dd className="font-semibold">{roleLabel}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-paper/70">
                    <Users className="size-4" aria-hidden="true" />
                    Team
                  </dt>
                  <dd className="font-semibold">{memberLabel}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-paper/70">Created</dt>
                  <dd className="font-semibold">{createdLabel}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-paper/70">Workspace link</dt>
                  <dd className="max-w-[10rem] truncate font-mono text-[0.7rem] text-lime">
                    /app/{context.workspace.slug}
                  </dd>
                </div>
              </dl>

              <p className="mt-5 rounded-xl border border-paper/10 bg-paper/5 px-3 py-2.5 text-xs leading-relaxed text-paper/65">
                Only people you invite can open this workspace.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
