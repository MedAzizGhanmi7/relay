"use client";

import { ArrowLeft, RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

/**
 * Root error boundary for failures outside the workspace shell (marketing,
 * auth, onboarding, account). `global-error.tsx` covers the root layout itself.
 */
export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Page failed to render:", error);
  }, [error]);

  return (
    <div className="bg-grid-paper flex min-h-dvh flex-col items-center justify-center px-5 py-12 text-center">
      <div className="w-full max-w-md rounded-[1.75rem] border border-ink bg-paper-raised p-8 shadow-[8px_8px_0_0_var(--color-ink)]">
        <span
          className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-ink/10 bg-signal-soft text-signal-deep"
          aria-hidden="true"
        >
          <TriangleAlert className="size-6" />
        </span>
        <p className="mt-6 font-mono text-[0.66rem] font-semibold tracking-[0.16em] text-ink-muted uppercase">
          Unexpected error
        </p>
        <h1 className="mt-3 font-display text-[2.1rem] leading-[1] font-bold tracking-[-0.045em] text-balance">
          Something slipped on this page.
        </h1>
        <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-soft">
          This one is on us. Nothing you entered was lost — try again, or head
          back to the start.
        </p>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ink bg-signal px-5 text-sm font-semibold text-ink shadow-[3px_3px_0_0_var(--color-ink)] transition-colors hover:bg-signal-deep hover:text-white"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ink/20 bg-paper-raised px-5 text-sm font-semibold text-ink transition-colors hover:border-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
