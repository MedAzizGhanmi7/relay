import type { Metadata } from "next";
import { History } from "lucide-react";
import { ActivityItem } from "@/components/activity/activity-item";
import { ButtonLink } from "@/components/ui/button";
import { eyebrowClasses } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import {
  ACTIVITY_PAGE_SIZE,
  listActivity,
} from "@/server/activity";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Activity",
  description:
    "The append-only history of handoffs, acknowledgements, resolutions, and carry-forwards in this workspace.",
};

function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

const pagerButtonClasses =
  "inline-flex items-center justify-center rounded-full border px-4 py-2 text-xs font-semibold transition-colors";

export default async function ActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const context = await getWorkspaceContext(slug);
  const feed = await listActivity(context.workspace.id, {
    page: parsePage(query.page),
    pageSize: ACTIVITY_PAGE_SIZE,
  });

  const now = new Date();
  const base = `/app/${context.workspace.slug}/activity`;
  const firstOnPage =
    feed.total === 0 ? 0 : (feed.page - 1) * feed.pageSize + 1;
  const lastOnPage = Math.min(feed.total, feed.page * feed.pageSize);

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className={`${eyebrowClasses} text-ink-muted`}>Activity</p>
          <h1 className="mt-2.5 font-display text-[2.4rem] leading-[0.98] font-bold tracking-[-0.045em] text-balance sm:text-[3rem]">
            The shift story.
          </h1>
          <p className="mt-3 max-w-xl text-[0.98rem] leading-relaxed text-ink-soft">
            Every handoff, acknowledgement, resolution, and carry-forward in{" "}
            <span className="font-semibold text-ink">
              {context.workspace.name}
            </span>
            , newest first. The log is append-only — nothing here is edited or
            deleted.
          </p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-ink/15 bg-paper-raised px-3.5 py-2 font-mono text-[0.62rem] font-semibold tracking-[0.1em] text-ink-soft uppercase">
          <History className="size-3.5 text-signal-deep" aria-hidden="true" />
          {feed.total} {feed.total === 1 ? "event" : "events"}
        </span>
      </header>

      <section
        aria-labelledby="activity-feed-heading"
        className="mt-8 overflow-hidden rounded-[1.75rem] border border-ink bg-paper-raised shadow-[7px_7px_0_0_var(--color-ink)]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-2.5">
            <span
              className="size-2 rounded-full bg-signal"
              aria-hidden="true"
            />
            <h2
              id="activity-feed-heading"
              className="font-mono text-[0.65rem] font-semibold tracking-[0.16em] text-ink uppercase"
            >
              Activity feed
            </h2>
          </div>
          <span className="rounded-full border border-line bg-paper px-3 py-1 font-mono text-[0.6rem] font-semibold tracking-[0.12em] text-ink-soft uppercase">
            {feed.total === 0
              ? "No events"
              : `Showing ${firstOnPage}–${lastOnPage} of ${feed.total}`}
          </span>
        </div>

        {feed.items.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-12 text-center sm:px-7">
            <span
              className="flex size-12 items-center justify-center rounded-2xl border border-ink/10 bg-lime-soft text-forest"
              aria-hidden="true"
            >
              <History className="size-5" />
            </span>
            <p className="mt-4 text-sm font-bold">Nothing on the record yet.</p>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-soft">
              As soon as your team writes a handoff or updates an item, every
              action lands here with who did it and when.
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-line px-5 sm:px-7">
            {feed.items.map((entry) => (
              <ActivityItem
                key={entry.id}
                entry={entry}
                handoffs={feed.handoffs}
                slug={context.workspace.slug}
                now={now}
              />
            ))}
          </ol>
        )}

        {feed.totalPages > 1 ? (
          <nav
            aria-label="Activity pagination"
            className="flex items-center justify-between gap-3 border-t border-line bg-paper/60 px-5 py-4 sm:px-7"
          >
            {feed.page > 1 ? (
              <ButtonLink
                href={`${base}?page=${feed.page - 1}`}
                variant="outline"
                size="sm"
              >
                Previous
              </ButtonLink>
            ) : (
              <span
                aria-disabled="true"
                className={cn(
                  pagerButtonClasses,
                  "cursor-not-allowed border-line text-ink-muted/60",
                )}
              >
                Previous
              </span>
            )}

            <span className="font-mono text-[0.62rem] font-semibold tracking-[0.12em] text-ink-soft uppercase">
              Page {feed.page} of {feed.totalPages}
            </span>

            {feed.page < feed.totalPages ? (
              <ButtonLink
                href={`${base}?page=${feed.page + 1}`}
                variant="outline"
                size="sm"
              >
                Next
              </ButtonLink>
            ) : (
              <span
                aria-disabled="true"
                className={cn(
                  pagerButtonClasses,
                  "cursor-not-allowed border-line text-ink-muted/60",
                )}
              >
                Next
              </span>
            )}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
