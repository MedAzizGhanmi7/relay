"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { signUpAction } from "@/app/actions/auth";
import { PasswordField } from "@/components/auth/password-field";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { inputBaseClasses, labelClasses } from "@/components/ui/styles";
import { initialAuthFormState } from "@/lib/form-state";
import { authHref } from "@/lib/next-path";
import { cn } from "@/lib/utils";

export function SignUpForm({ nextPath }: { nextPath?: string | null }) {
  const [state, formAction, pending] = useActionState(
    signUpAction,
    initialAuthFormState,
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const { name: nameError, email: emailError } = state.fieldErrors ?? {};
  const passwordError = state.fieldErrors?.password;
  const confirmPasswordError = state.fieldErrors?.confirmPassword;

  return (
    <div>
      <p className="font-mono text-[0.68rem] font-semibold tracking-[0.18em] text-signal-deep uppercase">
        Create your account
      </p>
      <h1 className="mt-3 font-display text-[2.35rem] leading-[1.02] font-bold tracking-[-0.045em] text-balance sm:text-[2.65rem]">
        Start handing off cleanly.
      </h1>
      <p className="mt-3 text-[0.98rem] leading-relaxed text-ink-soft">
        {nextPath?.startsWith("/invite/")
          ? "Create your account and we'll take you straight back to your invite."
          : "One account, then your workspace. It takes about ten seconds."}
      </p>

      <form action={formAction} className="mt-8 space-y-5">
        {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
        {state.message ? <FormAlert message={state.message} /> : null}

        <div>
          <label
            htmlFor="signup-name"
            className={cn(labelClasses, "mb-1.5 block")}
          >
            Full name
          </label>
          <input
            id="signup-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            minLength={2}
            maxLength={60}
            placeholder="Alex Morgan"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputBaseClasses}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? "signup-name-error" : undefined}
          />
          {nameError ? (
            <p
              id="signup-name-error"
              className="mt-1.5 text-sm font-medium text-danger"
            >
              {nameError}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="signup-email"
            className={cn(labelClasses, "mb-1.5 block")}
          >
            Work email
          </label>
          <input
            id="signup-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder="alex@yourteam.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputBaseClasses}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? "signup-email-error" : undefined}
          />
          {emailError ? (
            <p
              id="signup-email-error"
              className="mt-1.5 text-sm font-medium text-danger"
            >
              {emailError}
            </p>
          ) : null}
        </div>

        <PasswordField
          id="signup-password"
          name="password"
          label="Password"
          autoComplete="new-password"
          minLength={8}
          hint="8+ characters with at least one letter and one number."
          value={password}
          onChange={setPassword}
          error={passwordError}
        />

        <PasswordField
          id="signup-confirm-password"
          name="confirmPassword"
          label="Confirm password"
          autoComplete="new-password"
          minLength={8}
          placeholder="Type it once more"
          value={confirmPassword}
          onChange={setConfirmPassword}
          error={confirmPasswordError}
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
              Creating account...
            </>
          ) : (
            <>
              Create my account
              <ArrowRight className="size-4" aria-hidden="true" />
            </>
          )}
        </Button>

        <p className="text-center text-xs leading-relaxed text-ink-muted">
          Free while Relay is in early access. No credit card needed.
        </p>
      </form>

      <p className="mt-6 text-center text-sm text-ink-soft">
        Already have an account?{" "}
        <Link
          href={authHref("/sign-in", nextPath)}
          className="font-semibold text-ink underline decoration-signal decoration-2 underline-offset-4 transition-colors hover:text-signal-deep"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
