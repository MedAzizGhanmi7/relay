import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { sanitizeNextPath } from "@/lib/next-path";
import { redirectIfSignedIn } from "@/server/redirects";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Create your Relay account and set up a workspace for your team.",
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  const nextPath = sanitizeNextPath(Array.isArray(next) ? next[0] : next);

  await redirectIfSignedIn(nextPath);
  return <SignUpForm nextPath={nextPath} />;
}
