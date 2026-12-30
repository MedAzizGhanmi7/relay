import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  CheckCheck,
  History,
  Layers3,
  PenLine,
  RotateCw,
} from "lucide-react";
import Link from "next/link";
import { HandoffPreview } from "@/components/marketing/handoff-preview";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { ButtonLink } from "@/components/ui/button";
import { eyebrowClasses } from "@/components/ui/styles";
import { cn } from "@/lib/utils";

const teamTypes = [
  "Cafes & bakeries",
  "Labs",
  "Support desks",
  "Warehouses",
  "Hotel front desks",
  "Studios",
];

const whyRows = [
  {
    icon: Layers3,
    title: "One current handoff",
    description:
      "The next handoff replaces the last. No pinning, no scrolling, no “wait, which version is latest?”",
  },
  {
    icon: BadgeCheck,
    title: "Acknowledgement is the point",
    description:
      "Open is not the same as seen. The incoming crew confirms each item, and every confirmation leaves a receipt.",
  },
  {
    icon: RotateCw,
    title: "Unresolved work carries forward",
    description:
      "Still open when the next handoff is written? It moves across automatically, linked back to where it started.",
  },
  {
    icon: History,
    title: "The log writes itself",
    description:
      "Acknowledgements, resolutions, and carry-forwards land in an append-only activity trail. No extra admin.",
  },
];

const trustPoints = [
  "Free while in early access",
  "No credit card",
  "Set up in under a minute",
];

export default function HomePage() {
  return (
    <div className="min-h-dvh overflow-x-clip bg-paper">
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      <SiteHeader />

      <main id="main">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="bg-grid-paper pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black_15%,transparent_92%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-[-10rem] size-[34rem] rounded-full opacity-40 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, rgba(242,90,43,0.42) 0%, transparent 68%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[-12rem] left-[-12rem] size-[30rem] rounded-full opacity-35 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, rgba(201,241,108,0.7) 0%, transparent 68%)",
            }}
          />

          <div className="relative mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-10 px-5 pt-12 pb-16 sm:px-8 sm:pt-16 lg:grid-cols-[minmax(0,1.03fr)_minmax(0,0.97fr)] lg:gap-8 lg:pt-20 lg:pb-24">
            <div className="animate-rise">
              <p className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-paper-raised px-3.5 py-2 font-mono text-[0.62rem] font-semibold tracking-[0.13em] text-ink-soft uppercase shadow-[2px_2px_0_0_rgba(22,33,27,0.08)]">
                <span
                  className="animate-soft-pulse size-2 rounded-full bg-signal"
                  aria-hidden="true"
                />
                Shift handoffs for small teams
              </p>

              <h1 className="mt-6 font-display text-[3.35rem] leading-[0.9] font-bold tracking-[-0.055em] text-balance sm:text-[4.5rem] lg:text-[4.65rem] xl:text-[5.15rem]">
                The shift ends.
                <br />
                <span className="relative inline-block">
                  <span className="relative z-10 text-signal">Nothing</span>
                  <svg
                    viewBox="0 0 220 14"
                    preserveAspectRatio="none"
                    className="absolute -bottom-1 left-0 -z-0 h-3 w-full text-signal/55 sm:-bottom-2"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 9.5C40 3 126 3 216 7.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <br />
                gets lost.
              </h1>

              <p className="mt-6 max-w-[33rem] text-[1.04rem] leading-relaxed text-ink-soft sm:text-[1.1rem]">
                Relay turns messy shift changes into a clear handoff. Every
                open item gets acknowledged, followed up, or carried forward —
                so the next shift starts with context, not guesswork.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <ButtonLink href="/sign-up" size="lg" className="w-full sm:w-auto">
                  Start your workspace
                  <ArrowRight className="size-4" aria-hidden="true" />
                </ButtonLink>
                <ButtonLink
                  href="#how-it-works"
                  variant="outline"
                  size="lg"
                  className="w-full sm:w-auto"
                >
                  See how it works
                </ButtonLink>
              </div>

              <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2.5 text-sm font-medium text-ink-soft">
                {trustPoints.map((point) => (
                  <li key={point} className="flex items-center gap-1.5">
                    <span
                      className="flex size-4 items-center justify-center rounded-full bg-forest text-lime"
                      aria-hidden="true"
                    >
                      <Check className="size-2.5" strokeWidth={3} />
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
            </div>

            <div className="animate-rise-late">
              <HandoffPreview />
            </div>
          </div>
        </section>

        {/* Who it is for */}
        <section
          aria-label="Who Relay is for"
          className="border-y border-line bg-paper-raised"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 py-6 sm:px-8 lg:flex-row lg:items-center lg:gap-8">
            <p
              className={cn(
                eyebrowClasses,
                "shrink-0 text-ink-muted",
              )}
            >
              Built for the 6 a.m. switch
            </p>
            <ul className="flex flex-wrap gap-2">
              {teamTypes.map((team) => (
                <li
                  key={team}
                  className="rounded-full border border-line bg-paper px-3.5 py-1.5 text-sm font-medium text-ink-soft"
                >
                  {team}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className="paper-noise relative scroll-mt-16 overflow-hidden bg-forest-deep text-paper"
        >
          <div
            aria-hidden="true"
            className="bg-grid-dark pointer-events-none absolute inset-0"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 right-[-8rem] size-[30rem] rounded-full opacity-30 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, rgba(242,90,43,0.65) 0%, transparent 68%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 left-[-10rem] size-[28rem] rounded-full opacity-15 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, rgba(201,241,108,0.7) 0%, transparent 68%)",
            }}
          />

          <div className="relative z-10 mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.78fr)] lg:items-end lg:gap-16">
              <div>
                <p className={`${eyebrowClasses} text-lime`}>
                  How Relay works
                </p>
                <h2 className="mt-4 font-display text-[2.6rem] leading-[0.95] font-bold tracking-[-0.05em] text-balance sm:text-5xl lg:text-[3.6rem]">
                  A handoff with receipts.
                </h2>
              </div>
              <p className="max-w-md text-[1.02rem] leading-relaxed text-paper/65">
                Relay is built around three moments: writing the handoff,
                proving it was received, and making sure nothing open falls
                through the gap.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
              <article className="flex flex-col rounded-2xl border border-paper/12 bg-paper/[0.045] p-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[0.65rem] font-semibold tracking-[0.18em] text-lime">
                    01
                  </span>
                  <span className="flex size-10 items-center justify-center rounded-xl border border-paper/10 bg-paper/[0.06] text-paper">
                    <PenLine className="size-[18px]" aria-hidden="true" />
                  </span>
                </div>
                <h3 className="mt-7 font-display text-[1.65rem] leading-tight font-bold tracking-[-0.035em]">
                  Write the handoff
                </h3>
                <p className="mt-2.5 text-[0.94rem] leading-relaxed text-paper/65">
                  Open items, priority, owner, due time. One active handoff per
                  workspace, so nobody ever wonders which note is current.
                </p>
                <div className="mt-auto pt-8">
                  <div className="rounded-xl border border-paper/10 bg-forest-deep/75 p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[0.82rem] leading-snug font-semibold text-paper">
                        Cold bar fridge is reading 9°C
                      </p>
                      <span className="shrink-0 rounded-full bg-signal px-2.5 py-1 font-mono text-[0.54rem] font-semibold tracking-[0.08em] text-white uppercase">
                        High
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-3 text-[0.7rem] text-paper/50">
                      <span>Owner: Maya</span>
                      <span className="font-mono text-[0.58rem] tracking-[0.08em] uppercase">
                        Due 6:00 AM
                      </span>
                    </div>
                  </div>
                </div>
              </article>

              <article className="flex flex-col rounded-2xl border border-paper/12 bg-paper/[0.045] p-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[0.65rem] font-semibold tracking-[0.18em] text-lime">
                    02
                  </span>
                  <span className="flex size-10 items-center justify-center rounded-xl border border-paper/10 bg-paper/[0.06] text-paper">
                    <BadgeCheck className="size-[18px]" aria-hidden="true" />
                  </span>
                </div>
                <h3 className="mt-7 font-display text-[1.65rem] leading-tight font-bold tracking-[-0.035em]">
                  Get a receipt
                </h3>
                <p className="mt-2.5 text-[0.94rem] leading-relaxed text-paper/65">
                  The incoming crew acknowledges each item. You can see exactly
                  who has seen what, and when. No more “I thought you knew.”
                </p>
                <div className="mt-auto pt-8">
                  <div className="flex items-center gap-3 rounded-xl border border-paper/10 bg-forest-deep/75 p-3.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-lime text-xs font-bold text-forest">
                      M
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.82rem] leading-tight font-semibold text-paper">
                        Maya acknowledged
                      </p>
                      <p className="mt-0.5 text-[0.7rem] text-paper/50">
                        Pastry delivery · 19:42
                      </p>
                    </div>
                    <span
                      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-lime text-forest"
                      aria-hidden="true"
                    >
                      <CheckCheck className="size-3.5" />
                    </span>
                  </div>
                </div>
              </article>

              <article className="flex flex-col rounded-2xl border border-paper/12 bg-paper/[0.045] p-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[0.65rem] font-semibold tracking-[0.18em] text-lime">
                    03
                  </span>
                  <span className="flex size-10 items-center justify-center rounded-xl border border-paper/10 bg-paper/[0.06] text-paper">
                    <RotateCw className="size-[18px]" aria-hidden="true" />
                  </span>
                </div>
                <h3 className="mt-7 font-display text-[1.65rem] leading-tight font-bold tracking-[-0.035em]">
                  Carry it forward
                </h3>
                <p className="mt-2.5 text-[0.94rem] leading-relaxed text-paper/65">
                  When the next handoff is written, unresolved items move
                  across automatically. Nothing is retyped, and nothing quietly
                  disappears.
                </p>
                <div className="mt-auto pt-8">
                  <div className="rounded-xl border border-paper/10 bg-forest-deep/75 p-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-[0.6rem] font-semibold tracking-[0.1em] text-paper/50 uppercase">
                        Handoff #14
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-signal px-2.5 py-1 font-mono text-[0.56rem] font-semibold tracking-[0.08em] text-white uppercase">
                        → Handoff #15
                      </span>
                    </div>
                    <p className="mt-2.5 flex items-center gap-2 text-[0.82rem] leading-tight font-semibold text-paper">
                      <RotateCw
                        className="size-3.5 shrink-0 text-lime"
                        aria-hidden="true"
                      />
                      1 unresolved item carried
                    </p>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Why Relay */}
        <section
          id="why-relay"
          className="relative scroll-mt-20 overflow-hidden bg-paper"
        >
          <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-16 lg:py-28">
            <div>
              <p className={`${eyebrowClasses} text-signal-deep`}>
                Why Relay
              </p>
              <h2 className="mt-4 font-display text-[2.6rem] leading-[0.95] font-bold tracking-[-0.05em] text-balance sm:text-5xl">
                Not another group chat.{" "}
                <span className="text-ink-muted">
                  Not another to-do list.
                </span>
              </h2>
              <p className="mt-5 max-w-lg text-[1.02rem] leading-relaxed text-ink-soft">
                A to-do list is personal. A group chat is a scroll. Relay is
                the shared moment between two shifts, built around one
                question: what still needs a hand?
              </p>

              <div className="mt-8 max-w-lg rounded-2xl border border-forest/10 bg-lime-soft p-5">
                <p className="font-mono text-[0.62rem] font-semibold tracking-[0.15em] text-forest/70 uppercase">
                  The one rule
                </p>
                <p className="mt-2 font-display text-[1.4rem] leading-snug font-bold tracking-[-0.025em] text-forest">
                  An open item is never someone else&apos;s memory.
                </p>
              </div>

              <ButtonLink
                href="/sign-up"
                variant="outline"
                size="md"
                className="mt-8"
              >
                Start your workspace
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </ButtonLink>
            </div>

            <div className="rounded-[1.75rem] border border-line bg-paper-raised p-2 shadow-[6px_6px_0_0_rgba(22,33,27,0.08)]">
              <ul className="divide-y divide-line">
                {whyRows.map((row, index) => {
                  const Icon = row.icon;
                  return (
                    <li
                      key={row.title}
                      className="flex gap-4 rounded-2xl p-5 sm:gap-5 sm:p-6"
                    >
                      <div className="flex shrink-0 flex-col items-center gap-3">
                        <span className="flex size-11 items-center justify-center rounded-2xl border border-ink/10 bg-paper text-forest">
                          <Icon className="size-5" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-[0.58rem] font-semibold tracking-[0.12em] text-ink-muted">
                          0{index + 1}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-display text-[1.35rem] leading-tight font-bold tracking-[-0.03em]">
                          {row.title}
                        </h3>
                        <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-soft">
                          {row.description}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="bg-paper pt-2 pb-20 sm:pb-24">
          <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
            <div className="paper-noise relative overflow-hidden rounded-[2rem] border border-ink bg-forest-deep px-6 py-12 text-paper shadow-[10px_10px_0_0_var(--color-ink)] sm:px-10 lg:px-14 lg:py-16">
              <div
                aria-hidden="true"
                className="bg-grid-dark pointer-events-none absolute inset-0"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[-8rem] right-[-6rem] size-[26rem] rounded-full opacity-35 blur-3xl"
                style={{
                  background:
                    "radial-gradient(circle, rgba(242,90,43,0.7) 0%, transparent 68%)",
                }}
              />

              <div className="relative z-10 grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14">
                <div>
                  <p className={`${eyebrowClasses} text-lime`}>
                    Start your first handoff
                  </p>
                  <h2 className="mt-4 max-w-xl font-display text-[2.55rem] leading-[0.95] font-bold tracking-[-0.05em] text-balance sm:text-5xl">
                    The next shift starts with a clean handoff.
                  </h2>
                  <p className="mt-5 max-w-lg text-[1.02rem] leading-relaxed text-paper/65">
                    Set up a workspace for your crew in under a minute. Free
                    while Relay is in early access.
                  </p>

                  <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <ButtonLink
                      href="/sign-up"
                      variant="light"
                      size="lg"
                      className="w-full sm:w-auto"
                    >
                      Create your workspace
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </ButtonLink>
                    <Link
                      href="/sign-in"
                      className="rounded-full px-4 py-3 text-center text-sm font-semibold text-paper/75 underline decoration-paper/25 underline-offset-4 transition-colors hover:text-paper hover:decoration-lime"
                    >
                      I already have an account
                    </Link>
                  </div>
                </div>

                <div className="relative mx-auto w-full max-w-xs px-2 sm:px-0">
                  <div
                    aria-hidden="true"
                    className="absolute -top-4 -right-2 h-full w-full rotate-[5deg] rounded-2xl border border-paper/15 bg-lime"
                  />
                  <div className="relative rotate-[1.5deg] rounded-2xl border border-ink bg-paper p-5 text-ink shadow-[7px_7px_0_0_rgba(0,0,0,0.35)]">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-mono text-[0.58rem] font-semibold tracking-[0.15em] text-ink-muted uppercase">
                        Handoff receipt
                      </p>
                      <span className="rounded-full border border-line bg-paper-raised px-2.5 py-0.5 font-mono text-[0.56rem] font-semibold tracking-[0.08em] text-ink-soft uppercase">
                        #01
                      </span>
                    </div>

                    <div className="mt-5 flex items-start gap-3">
                      <span
                        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-forest text-lime"
                        aria-hidden="true"
                      >
                        <CheckCheck className="size-5" />
                      </span>
                      <div>
                        <p className="font-display text-[1.55rem] leading-[1.02] font-bold tracking-[-0.035em]">
                          Next shift covered.
                        </p>
                        <p className="mt-1.5 text-[0.82rem] leading-relaxed text-ink-soft">
                          3 items acknowledged. 1 carried forward.
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-line pt-3 font-mono text-[0.58rem] font-semibold tracking-[0.1em] text-ink-muted uppercase">
                      <span>Evening → Morning</span>
                      <span>Signed, sealed, handed off</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
