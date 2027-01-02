import type { Metadata } from "next";
import { ArrowLeft, RotateCw } from "lucide-react";
import { HandoffForm } from "@/components/handoffs/handoff-form";
import { ButtonLink } from "@/components/ui/button";
import { eyebrowClasses } from "@/components/ui/styles";
import { getActiveHandoff } from "@/server/handoffs";
import { listWorkspaceMembers } from "@/server/invites";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "New handoff",
  description:
    "Write the next shift handoff. Unresolved items from the active handoff carry forward automatically.",
};

export default async function NewHandoffPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const context = await getWorkspaceContext(slug);

  const [active, members] = await Promise.all([
    getActiveHandoff(context.workspace.id),
    listWorkspaceMembers(context.workspace.id),
  ]);

  const memberOptions = members.map((member) => ({
    id: member.userId,
    name: member.name,
  }));
  const unresolved = active
    ? active.counts.open + active.counts.acknowledged
    : 0;

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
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
        <p className={`${eyebrowClasses} mt-4 text-ink-muted`}>New handoff</p>
        <h1 className="mt-2.5 font-display text-[2.4rem] leading-[0.98] font-bold tracking-[-0.045em] text-balance sm:text-[3rem]">
          Write the next handoff.
        </h1>
        <p className="mt-3 max-w-2xl text-[0.98rem] leading-relaxed text-ink-soft">
          List what the incoming shift needs to know about{" "}
          <span className="font-semibold text-ink">
            {context.workspace.name}
          </span>
          . Items that are still open or acknowledged when you create the next
          handoff will carry forward automatically.
        </p>
      </header>

      {active ? (
        <div className="mt-6 flex items-start gap-3 rounded-2xl border border-signal/25 bg-signal-soft/70 px-4 py-3.5 text-sm leading-relaxed text-ink">
          <RotateCw
            className="mt-0.5 size-4 shrink-0 text-signal-deep"
            aria-hidden="true"
          />
          <p>
            <span className="font-bold">
              This supersedes “{active.title}”.
            </span>{" "}
            {unresolved > 0
              ? `${unresolved} unresolved ${unresolved === 1 ? "item" : "items"} will carry forward as open items in the new handoff.`
              : "There are no unresolved items to carry forward."}{" "}
            {active.counts.resolved > 0
              ? `${active.counts.resolved} resolved ${active.counts.resolved === 1 ? "item stays" : "items stay"} in the completed handoff.`
              : null}
          </p>
        </div>
      ) : null}

      <section className="mt-6 rounded-[1.75rem] border border-ink bg-paper-raised p-5 shadow-[7px_7px_0_0_var(--color-ink)] sm:p-7">
        <HandoffForm slug={context.workspace.slug} members={memberOptions} />
      </section>
    </div>
  );
}
