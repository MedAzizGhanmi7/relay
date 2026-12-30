import { ArrowLeft, Compass } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="bg-grid-paper flex min-h-dvh flex-col items-center justify-center px-5 py-12 text-center">
      <Logo href="/" />
      <div className="mt-10 w-full max-w-md rounded-[1.75rem] border border-ink bg-paper-raised p-8 shadow-[8px_8px_0_0_var(--color-ink)]">
        <span
          className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-ink/10 bg-signal-soft text-signal-deep"
          aria-hidden="true"
        >
          <Compass className="size-6" />
        </span>
        <p className="mt-6 font-mono text-[0.66rem] font-semibold tracking-[0.16em] text-ink-muted uppercase">
          404 · Off the board
        </p>
        <h1 className="mt-3 font-display text-[2.1rem] leading-[1] font-bold tracking-[-0.045em] text-balance">
          This page is not on your shift.
        </h1>
        <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-soft">
          The link may be wrong, or the workspace belongs to another team. Ask
          the person who shared it for a fresh link.
        </p>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <ButtonLink href="/" variant="outline" size="md">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to home
          </ButtonLink>
          <ButtonLink href="/sign-in" size="md">
            Open my workspace
          </ButtonLink>
        </div>
      </div>
      <p className="mt-8 text-sm text-ink-muted">
        Need an account?{" "}
        <Link
          href="/sign-up"
          className="font-semibold text-ink underline decoration-signal decoration-2 underline-offset-4"
        >
          Start free
        </Link>
      </p>
    </div>
  );
}
