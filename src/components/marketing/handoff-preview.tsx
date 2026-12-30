import {
  Check,
  CheckCheck,
  CircleCheck,
  History,
  RotateCw,
  TriangleAlert,
} from "lucide-react";

export function HandoffPreview() {
  return (
    <div
      className="relative mx-auto w-full max-w-[33rem] px-5 pt-6 pb-8 sm:px-7 lg:px-0"
      aria-label="Example Relay handoff card"
    >
      {/* Offset color sheets behind the handoff card */}
      <div
        aria-hidden="true"
        className="absolute top-8 right-3 h-[92%] w-[90%] rotate-[2.2deg] rounded-[1.9rem] border border-ink bg-lime sm:right-1"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-7 left-3 h-[58%] w-[36%] -rotate-[4deg] rounded-[1.5rem] bg-signal sm:left-2"
      />

      <article className="relative z-10 rounded-[1.75rem] border border-ink bg-paper-raised p-4 shadow-[9px_9px_0_0_var(--color-ink)] sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest font-display text-base font-bold text-lime">
              B
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm leading-tight font-bold">
                Bluebird Cafe
              </p>
              <p className="mt-0.5 truncate font-mono text-[0.58rem] font-medium tracking-[0.12em] text-ink-muted uppercase">
                Downtown · Evening → Morning
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-line bg-paper px-2.5 py-1 font-mono text-[0.58rem] font-semibold tracking-[0.1em] text-ink-soft uppercase">
            Handoff #14
          </span>
        </div>

        <div className="mt-4 flex items-start justify-between gap-3 border-t border-line pt-4">
          <div>
            <p className="font-mono text-[0.58rem] font-semibold tracking-[0.16em] text-ink-muted uppercase">
              Active handoff
            </p>
            <h3 className="mt-1.5 font-display text-[1.7rem] leading-none font-bold tracking-[-0.04em]">
              Evening → Morning
            </h3>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-forest/15 bg-lime-soft px-2.5 py-1 font-mono text-[0.56rem] font-semibold tracking-[0.1em] text-forest uppercase">
            <span
              className="animate-soft-pulse size-1.5 rounded-full bg-forest"
              aria-hidden="true"
            />
            Active
          </span>
        </div>

        <p className="mt-3 rounded-xl border border-line/80 bg-paper px-3.5 py-3 text-[0.84rem] leading-relaxed text-ink-soft">
          Morning crew: the bar is set up, but two things need eyes before
          open. Everything else is in the log.
        </p>

        <ul className="mt-3.5 space-y-2.5">
          <li className="relative overflow-hidden rounded-xl border border-line bg-paper-raised p-3 pl-4">
            <span
              className="absolute inset-y-0 left-0 w-1 bg-signal"
              aria-hidden="true"
            />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.86rem] leading-snug font-bold">
                  Cold bar fridge is reading 9°C
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.72rem] text-ink-muted">
                  <span className="inline-flex items-center gap-1 rounded-full border border-signal/20 bg-signal-soft px-2 py-0.5 font-mono text-[0.55rem] font-semibold tracking-[0.08em] text-signal-deep uppercase">
                    <TriangleAlert
                      className="size-2.5"
                      aria-hidden="true"
                    />
                    High
                  </span>
                  <span>Due before open</span>
                  <span aria-hidden="true">·</span>
                  <span>Needs acknowledgement</span>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ink/15 bg-paper px-2.5 py-1 font-mono text-[0.55rem] font-semibold tracking-[0.08em] text-ink-soft uppercase">
                <span
                  className="size-1.5 rounded-full border border-ink/50"
                  aria-hidden="true"
                />
                Open
              </span>
            </div>
          </li>

          <li className="relative overflow-hidden rounded-xl border border-line bg-paper-raised p-3 pl-4">
            <span
              className="absolute inset-y-0 left-0 w-1 bg-forest"
              aria-hidden="true"
            />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.86rem] leading-snug font-bold">
                  Pastry delivery arrived short 2 trays
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.72rem] text-ink-muted">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2 py-0.5 font-mono text-[0.55rem] font-semibold tracking-[0.08em] text-ink-soft uppercase">
                    Medium
                  </span>
                  <span>Maya acknowledged at 19:42</span>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-forest/15 bg-lime-soft px-2.5 py-1 font-mono text-[0.55rem] font-semibold tracking-[0.08em] text-forest uppercase">
                <CheckCheck className="size-3" aria-hidden="true" />
                Acknowledged
              </span>
            </div>
          </li>

          <li className="relative overflow-hidden rounded-xl border border-line bg-paper p-3 pl-4">
            <span
              className="absolute inset-y-0 left-0 w-1 bg-line-strong"
              aria-hidden="true"
            />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.86rem] leading-snug font-bold text-ink-soft">
                  Waiting on new blender blade
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.72rem] text-ink-muted">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper-raised px-2 py-0.5 font-mono text-[0.55rem] font-semibold tracking-[0.08em] text-ink-soft uppercase">
                    Low
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <RotateCw className="size-2.5" aria-hidden="true" />
                    Carried from Handoff #13
                  </span>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ink/10 bg-paper-deep px-2.5 py-1 font-mono text-[0.55rem] font-semibold tracking-[0.08em] text-ink-soft uppercase">
                <CircleCheck className="size-3" aria-hidden="true" />
                Carried
              </span>
            </div>
          </li>
        </ul>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[0.72rem] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <History className="size-3.5" aria-hidden="true" />
            Last action: Maya acknowledged a pastry item
          </span>
          <span className="font-mono text-[0.56rem] font-semibold tracking-[0.1em] uppercase">
            2h ago
          </span>
        </div>
      </article>

      {/* Floating receipts — decorative reinforcement of the core idea */}
      <div className="absolute -top-1 -right-1 z-20 hidden rotate-[3deg] items-center gap-2.5 rounded-xl border border-ink bg-paper-raised px-3 py-2.5 shadow-[4px_4px_0_0_var(--color-ink)] sm:flex">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-forest text-lime">
          <Check className="size-3.5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-[0.72rem] leading-tight font-bold">
            Receipt written
          </p>
          <p className="mt-0.5 font-mono text-[0.56rem] tracking-[0.06em] text-ink-muted">
            Maya · 19:42
          </p>
        </div>
      </div>

      <div className="absolute -bottom-1 -left-1 z-20 hidden -rotate-[2deg] items-center gap-2 rounded-full border border-ink bg-lime px-3.5 py-2 shadow-[3px_3px_0_0_var(--color-ink)] sm:flex">
        <RotateCw className="size-3.5" aria-hidden="true" />
        <span className="text-xs font-bold">1 item carried forward</span>
      </div>
    </div>
  );
}
