"use client";

import { ArrowLeft, FileQuestion } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

/**
 * Shown inside the workspace shell when a page under /app/[slug] calls
 * notFound() (for example a handoff id that does not exist in this workspace).
 */
export default function WorkspaceNotFound() {
  const params = useParams<{ slug?: string }>();
  const slug = typeof params?.slug === "string" ? params.slug : null;

  return (
    <div className="mx-auto flex min-h-[65vh] w-full max-w-2xl flex-col items-start justify-center px-5 py-12 sm:px-8">
      <span
        className="flex size-12 items-center justify-center rounded-2xl border border-ink/10 bg-paper-deep text-ink-soft"
        aria-hidden="true"
      >
        <FileQuestion className="size-5" />
      </span>
      <p className="mt-5 font-mono text-[0.66rem] font-semibold tracking-[0.16em] text-ink-muted uppercase">
        404 · Not on this board
      </p>
      <h1 className="mt-3 font-display text-[2.2rem] leading-[1] font-bold tracking-[-0.045em] text-balance sm:text-[2.6rem]">
        This handoff is not in this workspace.
      </h1>
      <p className="mt-3 max-w-lg text-[0.98rem] leading-relaxed text-ink-soft">
        The link may be wrong, or the record belongs to another team. Only
        handoffs from this workspace are visible here.
      </p>
      <div className="mt-7 flex flex-col gap-3 sm:flex-row">
        {slug ? (
          <Link
            href={`/app/${slug}/handoffs`}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ink bg-signal px-5 text-sm font-semibold text-ink shadow-[3px_3px_0_0_var(--color-ink)] transition-colors hover:bg-signal-deep hover:text-white"
          >
            All handoffs
          </Link>
        ) : null}
        <Link
          href={slug ? `/app/${slug}` : "/"}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ink/20 bg-paper-raised px-5 text-sm font-semibold text-ink transition-colors hover:border-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to overview
        </Link>
      </div>
    </div>
  );
}
