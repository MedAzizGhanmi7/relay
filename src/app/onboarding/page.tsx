import type { Metadata } from "next";
import { ArrowRight, Check, ShieldCheck, UserPlus, Users } from "lucide-react";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { OnboardingForm } from "@/components/onboarding/onboarding-form";
import { eyebrowClasses } from "@/components/ui/styles";
import { requireUser } from "@/lib/session";
import { getFirstName } from "@/lib/utils";
import { getWorkspacesForUser } from "@/server/workspaces";

export const metadata: Metadata = {
  title: "Create your workspace",
  description: "Name your team's Relay workspace and start handing off cleanly.",
  robots: { index: false, follow: false },
};

const steps = [
  {
    number: "01",
    title: "Name your workspace",
    description: "The team or location your crew will recognize.",
    state: "current",
  },
  {
    number: "02",
    title: "Invite your team",
    description: "Add the people on the other side of the shift.",
    state: "upcoming",
  },
  {
    number: "03",
    title: "Run your first handoff",
    description: "Write it once. Everyone sees what is still open.",
    state: "upcoming",
  },
] as const;

export default async function OnboardingPage() {
  const session = await requireUser();
  const workspaces = await getWorkspacesForUser(session.user.id);
  const existingWorkspace = workspaces[0];

  if (existingWorkspace) {
    redirect(`/app/${existingWorkspace.slug}`);
  }

  return (
    <div className="bg-grid-paper relative flex min-h-dvh flex-col overflow-hidden">
      <div
        className="pointer-events-none absolute -top-40 -right-32 size-[34rem] rounded-full opacity-40 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(242,90,43,0.35) 0%, transparent 68%)",
        }}
      />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <Logo href="/" />
        <span className="rounded-full border border-line-strong/70 bg-paper-raised/80 px-3 py-1.5 font-mono text-[0.64rem] font-semibold tracking-[0.14em] text-ink-soft uppercase">
          Setup · Step 1 of 3
        </span>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 grid-cols-[minmax(0,1fr)] items-center gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16 lg:py-14">
        <section className="animate-rise">
          <p className={`${eyebrowClasses} text-signal-deep`}>
            Welcome, {getFirstName(session.user.name)}
          </p>
          <h1 className="mt-4 max-w-xl font-display text-[2.75rem] leading-[0.98] font-bold tracking-[-0.05em] text-balance sm:text-6xl">
            Give your team a place to{" "}
            <span className="relative inline-block">
              <span className="relative z-10">hand off.</span>
              <span
                className="absolute right-0 bottom-1.5 left-0 -z-0 h-3 -rotate-1 rounded-sm bg-lime"
                aria-hidden="true"
              />
            </span>
          </h1>
          <p className="mt-5 max-w-lg text-[1.05rem] leading-relaxed text-ink-soft">
            Relay keeps one active handoff for your team. Every open item is
            acknowledged, resolved, or carried forward to the next shift.
          </p>

          <div className="mt-9 max-w-xl rounded-2xl border border-ink/10 bg-paper-raised p-2 shadow-[6px_6px_0_0_rgba(22,33,27,0.08)]">
            <ol className="divide-y divide-line">
              {steps.map((step) => {
                const isCurrent = step.state === "current";
                return (
                  <li
                    key={step.number}
                    className={`flex items-center gap-4 rounded-xl px-4 py-3.5 ${
                      isCurrent ? "bg-ink text-paper" : ""
                    }`}
                  >
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-full border font-mono text-[0.68rem] font-bold ${
                        isCurrent
                          ? "border-paper/20 bg-signal text-ink"
                          : "border-line-strong bg-paper text-ink-soft"
                      }`}
                    >
                      {step.number}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.95rem] leading-tight font-semibold">
                        {step.title}
                      </p>
                      <p
                        className={`mt-0.5 text-sm ${
                          isCurrent ? "text-paper/75" : "text-ink-muted"
                        }`}
                      >
                        {step.description}
                      </p>
                    </div>
                    {isCurrent ? (
                      <span className="hidden rounded-full border border-paper/20 px-2.5 py-1 font-mono text-[0.6rem] font-semibold tracking-[0.1em] text-lime uppercase sm:inline-flex">
                        You are here
                      </span>
                    ) : (
                      <ArrowRight
                        className="size-4 shrink-0 text-ink-muted/60"
                        aria-hidden="true"
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <section className="animate-rise-late">
          <div className="relative rounded-[1.75rem] border border-ink bg-paper-raised p-6 shadow-[8px_8px_0_0_var(--color-ink)] sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <span className="flex size-11 items-center justify-center rounded-2xl border border-ink/10 bg-lime-soft text-forest">
                <Users className="size-5" aria-hidden="true" />
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1 font-mono text-[0.62rem] font-semibold tracking-[0.1em] text-ink-soft uppercase">
                <ShieldCheck className="size-3.5 text-forest" aria-hidden="true" />
                Owner access
              </span>
            </div>

            <h2 className="mt-6 font-display text-3xl leading-[1.02] font-bold tracking-[-0.04em]">
              Create your workspace
            </h2>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-soft">
              You will be its owner. Inviting your crew comes next.
            </p>

            <OnboardingForm />

            <div className="mt-7 border-t border-line pt-5">
              <p className="font-mono text-[0.63rem] font-semibold tracking-[0.14em] text-ink-muted uppercase">
                What you are setting up
              </p>
              <ul className="mt-3 space-y-2.5 text-sm text-ink-soft">
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-forest"
                    aria-hidden="true"
                  />
                  One active handoff at a time, so there is no confusion about
                  what is current.
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-forest"
                    aria-hidden="true"
                  />
                  A receipt for every open item: who acknowledged it, and when.
                </li>
                <li className="flex items-start gap-2.5">
                  <UserPlus
                    className="mt-0.5 size-4 shrink-0 text-forest"
                    aria-hidden="true"
                  />
                  Invite links for your team in the next step.
                </li>
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-5 pb-6 text-xs text-ink-muted sm:px-8">
        <span>Signed in as {session.user.email}</span>
        <span>Relay · Setup</span>
      </footer>
    </div>
  );
}
