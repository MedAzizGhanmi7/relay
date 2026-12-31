import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  ClipboardList,
  Plus,
  UserRound,
} from "lucide-react";
import {
  HandoffStatusBadge,
  ItemStatusChip,
  PriorityChip,
} from "@/components/handoffs/badges";
import { ButtonLink } from "@/components/ui/button";
import { eyebrowClasses } from "@/components/ui/styles";
import { formatDateTime } from "@/lib/utils";
import { getHandoffDetail } from "@/server/handoffs";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Handoff",
};

export default async function HandoffDetailPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  const context = await getWorkspaceContext(slug);
  const handoff = await getHandoffDetail(context.workspace.id, id);

  if (!handoff) {
    notFound();
  }

  const counts = [
    { label: "Open items", short: "Open", value: handoff.counts.open },
    {
      label: "Acknowledged items",
      short: "Acknowledged",
      value: handoff.counts.acknowledged,
    },
    { label: "Resolved items", short: "Resolved", value: handoff.counts.resolved },
    {
      label: "Carried forward items",
      short: "Carried forward",
      value: handoff.counts.carriedForward,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header>
        <ButtonLink
          href={`/app/${context.workspace.slug}/handoffs`}
          variant="ghost"
          size="sm"
          className="-ml-4"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          All handoffs
        </ButtonLink>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className={`${eyebrowClasses} text-ink-muted`}>
                Handoff #{handoff.sequence}
              </p>
              <HandoffStatusBadge status={handoff.status} />
            </div>
            <h1 className="mt-2.5 font-display text-[2.4rem] leading-[0.98] font-bold tracking-[-0.045em] break-words text-balance sm:text-[3rem]">
              {handoff.title}
            </h1>
            {handoff.summary ? (
              <p className="mt-3 max-w-2xl text-[0.98rem] leading-relaxed text-ink-soft">
                {handoff.summary}
              </p>
            ) : null}
            <p className="mt-4 text-xs text-ink-muted">
              Created by{" "}
              <span className="font-semibold text-ink-soft">
                {handoff.createdByName}
              </span>{" "}
              · {formatDateTime(handoff.createdAt)}
              {handoff.completedAt
                ? ` · Completed ${formatDateTime(handoff.completedAt)}`
                : null}
            </p>
          </div>

          <ButtonLink
            href={`/app/${context.workspace.slug}/handoffs/new`}
            variant="outline"
            size="md"
            className="shrink-0"
          >
            <Plus className="size-4" aria-hidden="true" />
            New handoff
          </ButtonLink>
        </div>
      </header>

      {handoff.status === "completed" ? (
        <p className="mt-6 rounded-2xl border border-line bg-paper px-4 py-3 text-sm leading-relaxed text-ink-soft">
          This handoff is completed and read-only. Resolved items stay here;
          anything that was still open or acknowledged moved to the next
          handoff.
        </p>
      ) : null}

      <dl
        className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4"
        aria-label="Handoff item counts"
      >
        {counts.map((item) => (
          <div
            key={item.short}
            role="group"
            aria-label={`${item.short}: ${item.value}`}
            className="rounded-2xl border border-line bg-paper-raised p-4"
          >
            <dt className="font-mono text-[0.6rem] font-semibold tracking-[0.12em] text-ink-muted uppercase">
              {item.short}
            </dt>
            <dd className="mt-1.5 font-display text-3xl leading-none font-bold">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>

      <section
        aria-labelledby="handoff-items-heading"
        className="mt-8 overflow-hidden rounded-[1.75rem] border border-ink bg-paper-raised shadow-[7px_7px_0_0_var(--color-ink)]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-2.5">
            <span
              className="size-2 rounded-full bg-signal"
              aria-hidden="true"
            />
            <h2
              id="handoff-items-heading"
              className="font-mono text-[0.65rem] font-semibold tracking-[0.16em] text-ink uppercase"
            >
              Items
            </h2>
          </div>
          <span className="rounded-full border border-line bg-paper px-3 py-1 font-mono text-[0.6rem] font-semibold tracking-[0.12em] text-ink-soft uppercase">
            {handoff.counts.total}{" "}
            {handoff.counts.total === 1 ? "item" : "items"}
          </span>
        </div>

        {handoff.items.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-10 text-center sm:px-7">
            <span
              className="flex size-12 items-center justify-center rounded-2xl border border-ink/10 bg-lime-soft text-forest"
              aria-hidden="true"
            >
              <ClipboardList className="size-5" />
            </span>
            <p className="mt-4 text-sm font-bold">No items in this handoff.</p>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-soft">
              Items added to a handoff show up here with their status, owner,
              and priority.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {handoff.items.map((item) => (
              <li key={item.id} className="px-5 py-5 sm:px-7">
                <div className="flex flex-wrap items-center gap-2">
                  <ItemStatusChip status={item.status} />
                  <PriorityChip priority={item.priority} />
                  {item.carriedFromItemId && item.status !== "carried_forward" ? (
                    <span className="inline-flex items-center rounded-full border border-line bg-paper px-2.5 py-0.5 font-mono text-[0.58rem] font-semibold tracking-[0.1em] text-ink-soft uppercase">
                      Carried from earlier handoff
                    </span>
                  ) : null}
                </div>

                <h3 className="mt-3 text-base leading-snug font-bold break-words text-ink">
                  {item.title}
                </h3>
                {item.details ? (
                  <p className="mt-1.5 max-w-3xl text-sm leading-relaxed whitespace-pre-line text-ink-soft">
                    {item.details}
                  </p>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <UserRound className="size-3.5" aria-hidden="true" />
                    Owner:{" "}
                    <span className="font-semibold text-ink-soft">
                      {item.ownerName ?? "Unassigned"}
                    </span>
                  </span>
                  {item.dueAt ? (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock className="size-3.5" aria-hidden="true" />
                      Due:{" "}
                      <span className="font-semibold text-ink-soft">
                        {formatDateTime(item.dueAt)}
                      </span>
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
