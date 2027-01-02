"use client";

import { ArrowLeft, RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/**
 * Error boundary for workspace pages. Catches failures below the workspace
 * layout so the sidebar and header stay usable. The production message is
 * intentionally generic; server logs keep the real cause.
 */
export default function WorkspaceError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const params = useParams<{ slug?: string }>();
  const slug = typeof params?.slug === "string" ? params.slug : null;

  useEffect(() => {
    console.error("Workspace page failed to render:", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[65vh] w-full max-w-2xl flex-col items-start justify-center px-5 py-12 sm:px-8">
      <span
        className="flex size-12 items-center justify-center rounded-2xl border border-signal/25 bg-signal-soft text-signal-deep"
        aria-hidden="true"
      >
        <TriangleAlert className="size-5" />
      </span>
      <p className="mt-5 font-mono text-[0.66rem] font-semibold tracking-[0.16em] text-ink-muted uppercase">
        Something dropped
      </p>
      <h1 className="mt-3 font-display text-[2.2rem] leading-[1] font-bold tracking-[-0.045em] text-balance sm:text-[2.6rem]">
        This part of the board did not load.
      </h1>
      <p className="mt-3 max-w-lg text-[0.98rem] leading-relaxed text-ink-soft">
        The workspace is still here and nothing was lost. Try loading this view
        again, or head back to the overview.
      </p>
      <div className="mt-7 flex flex-col gap-3 sm:flex-row">
        <Button type="button" onClick={() => retry()} size="md">
          <RotateCcw className="size-4" aria-hidden="true" />
          Try again
        </Button>
        <Link
          href={slug ? `/app/${slug}` : "/"}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ink/20 bg-paper-raised px-5 text-sm font-semibold text-ink transition-colors hover:border-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {slug ? "Back to overview" : "Back to home"}
        </Link>
      </div>
    </div>
  );
}
