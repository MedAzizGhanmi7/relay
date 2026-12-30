import { ArrowRight, Check, Clock3 } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { eyebrowClasses } from "@/components/ui/styles";

const sampleItems = [
  {
    title: "Cold bar fridge is reading 9°C",
    meta: "High priority",
    state: "Open",
    stateClass: "border-signal/30 bg-signal-soft text-signal-deep",
  },
  {
    title: "Waiting on new blender blade",
    meta: "Carried from #13",
    state: "Carried",
    stateClass: "border-ink/15 bg-paper-deep text-ink-soft",
  },
];

export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <aside className="paper-noise relative hidden overflow-hidden bg-forest-deep text-paper lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        <div className="bg-grid-dark pointer-events-none absolute inset-0" />
        <div
          className="pointer-events-none absolute -top-24 -right-28 size-[28rem] rounded-full opacity-30 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(242,90,43,0.65) 0%, transparent 68%)",
          }}
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-20 size-[24rem] rounded-full opacity-20 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(201,241,108,0.65) 0%, transparent 68%)",
          }}
        />

        <div className="relative z-10">
          <Logo inverted href="/" />
        </div>

        <div className="relative z-10 max-w-xl py-10">
          <p className={`${eyebrowClasses} text-lime`}>
            The shift handoff log
          </p>
          <h2 className="mt-4 font-display text-[2.85rem] leading-[0.98] font-bold tracking-[-0.045em] text-balance xl:text-[3.4rem]">
            The shift ends.
            <br />
            <span className="text-signal">Nothing</span> gets lost.
          </h2>
          <p className="mt-5 max-w-md text-[1.02rem] leading-relaxed text-paper/70">
            Every open item gets acknowledged, followed up, or carried forward
            to the next shift. No group-chat archaeology required.
          </p>

          <div className="mt-9 max-w-md rotate-[-1.1deg] rounded-2xl border border-ink bg-paper p-4 text-ink shadow-[8px_8px_0_0_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-ink text-paper">
                  <Clock3 className="size-3.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm leading-tight font-bold">
                    Evening → Morning
                  </p>
                  <p className="font-mono text-[0.64rem] tracking-[0.12em] text-ink-muted uppercase">
                    Bluebird Cafe · Handoff #14
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-forest/20 bg-lime-soft px-2.5 py-1 font-mono text-[0.6rem] font-semibold tracking-[0.1em] text-forest uppercase">
                <span className="size-1.5 rounded-full bg-forest" />
                Active
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {sampleItems.map((item, index) => (
                <div
                  key={item.title}
                  className="flex items-center gap-3 rounded-xl border border-line bg-paper-raised px-3 py-2.5"
                >
                  <span
                    className={`flex size-6 shrink-0 items-center justify-center rounded-md border font-mono text-[0.62rem] font-bold ${
                      index === 0
                        ? "border-ink bg-signal text-white"
                        : "border-line-strong bg-paper-deep text-ink-soft"
                    }`}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.82rem] leading-tight font-semibold">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[0.7rem] text-ink-muted">
                      {item.meta}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[0.56rem] font-semibold tracking-[0.08em] uppercase ${item.stateClass}`}
                  >
                    {item.state}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 text-[0.72rem] font-medium text-ink-soft">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-forest" aria-hidden="true" />
                2 items passed on
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[0.62rem] tracking-[0.08em] uppercase">
                See the handoff
                <ArrowRight className="size-3" aria-hidden="true" />
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-sm text-paper/55">
          <span className="size-1.5 rounded-full bg-lime" />
          Built for teams that cannot afford a dropped detail.
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
          <div className="lg:hidden">
            <Logo href="/" />
          </div>
          <Link
            href="/"
            className="ml-auto rounded-lg text-sm font-semibold text-ink-soft transition-colors hover:text-ink"
          >
            ← Back to home
          </Link>
        </header>

        <main className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8 lg:px-12">
          <div className="w-full max-w-[27rem]">{children}</div>
        </main>

        <footer className="px-5 pb-6 text-center text-xs text-ink-muted sm:px-8 lg:px-12">
          Relay · Shift handoffs without the gaps
        </footer>
      </div>
    </div>
  );
}
