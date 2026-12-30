import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Logo href="/" />

        <nav
          aria-label="Primary"
          className="hidden items-center gap-8 text-sm font-semibold text-ink-soft md:flex"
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
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/sign-in"
            className="rounded-full px-3 py-2 text-sm font-semibold text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
          >
            Log in
          </Link>
          <ButtonLink href="/sign-up" size="sm" className="h-10 px-4">
            Start free
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
