"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { signInAction } from "@/app/actions/auth";
import { PasswordField } from "@/components/auth/password-field";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { inputBaseClasses, labelClasses } from "@/components/ui/styles";
import { initialAuthFormState } from "@/lib/form-state";
import { authHref } from "@/lib/next-path";
import { cn } from "@/lib/utils";

export function SignInForm({ nextPath }: { nextPath?: string | null }) {
  const [state, formAction, pending] = useActionState(
    signInAction,
    initialAuthFormState,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const emailError = state.fieldErrors?.email;
  const passwordError = state.fieldErrors?.password;

  return (
    <div>
      <p className="font-mono text-[0.68rem] font-semibold tracking-[0.18em] text-signal-deep uppercase">
        Welcome back
      </p>
      <h1 className="mt-3 font-display text-[2.35rem] leading-[1.02] font-bold tracking-[-0.045em] text-balance sm:text-[2.65rem]">
        Pick up where you left off.
      </h1>
      <p className="mt-3 text-[0.98rem] leading-relaxed text-ink-soft">
        {nextPath?.startsWith("/invite/")
          ? "Sign in and we'll take you straight back to your invite."
          : "Sign in to open your workspace and see what needs a hand."}
      </p>

      <form action={formAction} className="mt-8 space-y-5">
        {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
        {state.message ? <FormAlert message={state.message} /> : null}

        <div>
          <label
            htmlFor="signin-email"
            className={cn(labelClasses, "mb-1.5 block")}
          >
            Email
          </label>
          <input
            id="signin-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder="you@yourteam.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputBaseClasses}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? "signin-email-error" : undefined}
          />
          {emailError ? (
            <p
              id="signin-email-error"
              className="mt-1.5 text-sm font-medium text-danger"
            >
              {emailError}
            </p>
          ) : null}
        </div>

        <PasswordField
          id="signin-password"
          name="password"
          label="Password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={setPassword}
          error={passwordError}
        />

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={pending}
          aria-disabled={pending}
        >
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Signing in...
            </>
          ) : (
            <>
              Sign in
              <ArrowRight className="size-4" aria-hidden="true" />
            </>
          )}
        </Button>
      </form>

      <p className="mt-7 text-center text-sm text-ink-soft">
        New to Relay?{" "}
        <Link
          href={authHref("/sign-up", nextPath)}
          className="font-semibold text-ink underline decoration-signal decoration-2 underline-offset-4 transition-colors hover:text-signal-deep"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
