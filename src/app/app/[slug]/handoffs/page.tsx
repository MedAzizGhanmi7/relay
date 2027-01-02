import type { Metadata } from "next";
import { ArrowRight, ClipboardList, Plus } from "lucide-react";
import Link from "next/link";
import { HandoffStatusBadge } from "@/components/handoffs/badges";
import { ButtonLink } from "@/components/ui/button";
import { eyebrowClasses } from "@/components/ui/styles";
import { cn, formatDate } from "@/lib/utils";
import { listHandoffs, type HandoffSummary } from "@/server/handoffs";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Handoffs",
  description:
    "Every shift handoff in this workspace, with the active handoff pinned first and completed handoffs kept as history.",
};

function CountsLine({ counts }: { counts: HandoffSummary["counts"] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[0.6rem] font-semibold tracking-[0.08em] text-ink-soft uppercase">
      <span>{counts.open} open</span>
      <span>{counts.acknowledged} acknowledged</span>
      <span>{counts.resolved} resolved</span>
      {counts.carriedForward > 0 ? (
        <span>{counts.carriedForward} carried</span>
      ) : null}
    </span>
  );
}

function HandoffCard({
  slug,
  handoff,
}: {
  slug: string;
  handoff: HandoffSummary;
}) {
  const href = `/app/${slug}/handoffs/${handoff.id}`;

  return (
    <article
      className={cn(
        "rounded-[1.75rem] bg-paper-raised p-5 sm:p-6",
        handoff.status === "active"
          ? "border border-ink shadow-[7px_7px_0_0_var(--color-ink)]"
          : "border border-line",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[0.6rem] font-semibold tracking-[0.14em] text-ink-muted uppercase">
            Handoff #{handoff.sequence} · {formatDate(handoff.createdAt)}
          </p>
          <h3 className="mt-1.5 font-display text-2xl leading-tight font-bold tracking-[-0.03em] break-words">
            <Link
              href={href}
              className="underline-offset-4 transition-colors hover:text-signal-deep hover:underline"
            >
              {handoff.title}
            </Link>
          </h3>
          {handoff.summary ? (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
              {handoff.summary}
            </p>
          ) : null}
        </div>
        <HandoffStatusBadge status={handoff.status} />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line pt-4 text-xs text-ink-soft">
        <span>
          Created by <span className="font-semibold text-ink">{handoff.createdByName}</span>
        </span>
        <CountsLine counts={handoff.counts} />
        <ButtonLink
          href={href}
          variant="outline"
          size="sm"
          className="ml-auto"
          aria-label={`Open handoff #${handoff.sequence}: ${handoff.title}`}
        >
          Open handoff
          <ArrowRight className="size-4" aria-hidden="true" />
        </ButtonLink>
      </div>
    </article>
  );
}

export default async function HandoffsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const context = await getWorkspaceContext(slug);
  const handoffs = await listHandoffs(context.workspace.id);
  const active = handoffs.find((item) => item.status === "active") ?? null;
  const completed = handoffs.filter((item) => item.status === "completed");

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className={`${eyebrowClasses} text-ink-muted`}>Handoffs</p>
          <h1 className="mt-2.5 font-display text-[2.4rem] leading-[0.98] font-bold tracking-[-0.045em] text-balance sm:text-[3rem]">
            Shift handoffs.
          </h1>
          <p className="mt-3 max-w-xl text-[0.98rem] leading-relaxed text-ink-soft">
            Every handoff for{" "}
            <span className="font-semibold text-ink">
              {context.workspace.name}
            </span>
            . The active one stays on top; completed handoffs remain readable.
          </p>
        </div>

        <ButtonLink
          href={`/app/${context.workspace.slug}/handoffs/new`}
          size="lg"
          className="w-fit shrink-0"
        >
          <Plus className="size-4" aria-hidden="true" />
          New handoff
        </ButtonLink>
      </header>

      {handoffs.length === 0 ? (
        <section className="mt-8 rounded-[1.75rem] border border-dashed border-line-strong bg-paper-raised p-8 text-center sm:p-12">
          <span
            className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-ink/10 bg-lime-soft text-forest"
            aria-hidden="true"
          >
            <ClipboardList className="size-6" />
          </span>
          <h2 className="mt-5 font-display text-2xl font-bold tracking-[-0.03em]">
            No handoffs yet.
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
            Write the first handoff to give the next shift a clear list of what
            still needs a hand — and a receipt when they have seen it.
          </p>
          <ButtonLink
            href={`/app/${context.workspace.slug}/handoffs/new`}
            size="lg"
            className="mt-6"
          >
            <Plus className="size-4" aria-hidden="true" />
            Write the first handoff
          </ButtonLink>
        </section>
      ) : (
        <div className="mt-8 space-y-10">
          {active ? (
            <section aria-labelledby="active-handoffs-heading">
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="active-handoffs-heading"
                  className="font-mono text-[0.65rem] font-semibold tracking-[0.16em] text-ink uppercase"
                >
                  Active handoff
                </h2>
                <span className="font-mono text-[0.6rem] font-semibold tracking-[0.1em] text-ink-muted uppercase">
                  1 active
                </span>
              </div>
              <div className="mt-3">
                <HandoffCard slug={context.workspace.slug} handoff={active} />
              </div>
            </section>
          ) : null}

          {completed.length > 0 ? (
            <section aria-labelledby="completed-handoffs-heading">
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="completed-handoffs-heading"
                  className="font-mono text-[0.65rem] font-semibold tracking-[0.16em] text-ink uppercase"
                >
                  Completed
                </h2>
                <span className="font-mono text-[0.6rem] font-semibold tracking-[0.1em] text-ink-muted uppercase">
                  {completed.length}{" "}
                  {completed.length === 1 ? "handoff" : "handoffs"}
                </span>
              </div>
              <div className="mt-3 space-y-4">
                {completed.map((handoff) => (
                  <HandoffCard
                    key={handoff.id}
                    slug={context.workspace.slug}
                    handoff={handoff}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
