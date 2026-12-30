import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/sign-in-form";
import { redirectIfSignedIn } from "@/server/redirects";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your Relay workspace.",
};

export default async function SignInPage() {
  await redirectIfSignedIn();
  return <SignInForm />;
}
