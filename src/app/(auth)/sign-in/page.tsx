import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/sign-in-form";
import { sanitizeNextPath } from "@/lib/next-path";
import { redirectIfSignedIn } from "@/server/redirects";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your Relay workspace.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  const nextPath = sanitizeNextPath(Array.isArray(next) ? next[0] : next);

  await redirectIfSignedIn(nextPath);
  return <SignInForm nextPath={nextPath} />;
}
