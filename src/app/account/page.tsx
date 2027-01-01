import { KeyRound, LogOut, UserRound } from "lucide-react";
import { signOutAllSessionsAction } from "@/app/actions/auth";
import {
  ChangePasswordForm,
  DisplayNameForm,
} from "@/components/account/account-forms";
import { Button } from "@/components/ui/button";
import { eyebrowClasses } from "@/components/ui/styles";
import { requireUser } from "@/lib/session";

export default async function AccountPage() {
  const session = await requireUser();

  return (
    <div>
      <header>
        <p className={`${eyebrowClasses} text-ink-muted`}>Account</p>
        <h1 className="mt-2.5 font-display text-[2.4rem] leading-[0.98] font-bold tracking-[-0.045em] text-balance sm:text-[2.8rem]">
          Your account.
        </h1>
        <p className="mt-3 max-w-xl text-[0.98rem] leading-relaxed text-ink-soft">
          Signed in as{" "}
          <span className="font-semibold text-ink">{session.user.email}</span>.
          Update how your name appears on handoffs and receipts, or change your
          password.
        </p>
      </header>

      <div className="mt-8 space-y-6">
        <section
          aria-labelledby="profile-heading"
          className="rounded-[1.75rem] border border-line bg-paper-raised p-5 sm:p-7"
        >
          <div className="flex items-start gap-3">
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-signal/20 bg-signal-soft text-signal-deep"
              aria-hidden="true"
            >
              <UserRound className="size-5" />
            </span>
            <div>
              <h2
                id="profile-heading"
                className="font-display text-2xl leading-tight font-bold tracking-[-0.03em]"
              >
                Profile
              </h2>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
                This name appears in the sidebar, on handoffs you write, and on
                the receipts you leave when you acknowledge or resolve an item.
              </p>
            </div>
          </div>

          <DisplayNameForm
            initialName={session.user.name}
            email={session.user.email}
          />
        </section>

        <section
          aria-labelledby="password-heading"
          className="rounded-[1.75rem] border border-line bg-paper-raised p-5 sm:p-7"
        >
          <div className="flex items-start gap-3">
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-ink/10 bg-lime-soft text-forest"
              aria-hidden="true"
            >
              <KeyRound className="size-5" />
            </span>
            <div>
              <h2
                id="password-heading"
                className="font-display text-2xl leading-tight font-bold tracking-[-0.03em]"
              >
                Password
              </h2>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
                Enter your current password to set a new one. We check the
                current password on the server before changing anything.
              </p>
            </div>
          </div>

          <ChangePasswordForm />
        </section>

        <section
          aria-labelledby="sessions-heading"
          className="rounded-[1.75rem] border border-line bg-paper-raised p-5 sm:p-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-danger/20 bg-danger-soft text-danger"
                aria-hidden="true"
              >
                <LogOut className="size-5" />
              </span>
              <div>
                <h2
                  id="sessions-heading"
                  className="font-display text-2xl leading-tight font-bold tracking-[-0.03em]"
                >
                  Sessions
                </h2>
                <p
                  id="sessions-description"
                  className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft"
                >
                  Sign out of Relay on every browser and device, including this
                  one. Other people&apos;s accounts are never affected.
                </p>
              </div>
            </div>

            <form action={signOutAllSessionsAction}>
              <Button
                type="submit"
                variant="outline"
                size="md"
                className="border-danger/40 text-danger hover:bg-danger-soft"
                aria-describedby="sessions-description"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out of all sessions
              </Button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
