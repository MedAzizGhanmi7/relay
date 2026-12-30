import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-line bg-paper">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-5">
          <Logo href="/" />
          <p className="text-sm text-ink-muted">
            Shift handoffs without the gaps.
          </p>
        </div>

        <nav
          aria-label="Footer"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-semibold text-ink-soft"
        >
          <Link
            href="#how-it-works"
            className="rounded-md transition-colors hover:text-ink"
          >
            How it works
          </Link>
          <Link
            href="#why-relay"
            className="rounded-md transition-colors hover:text-ink"
          >
            Why Relay
          </Link>
          <Link
            href="/sign-in"
            className="rounded-md transition-colors hover:text-ink"
          >
            Log in
          </Link>
          <Link
            href="/sign-up"
            className="rounded-md transition-colors hover:text-ink"
          >
            Start free
          </Link>
        </nav>
      </div>
      <div className="mx-auto w-full max-w-6xl px-5 pb-7 text-xs text-ink-muted sm:px-8">
        © {year} Relay. Built in public.
      </div>
    </footer>
  );
}
