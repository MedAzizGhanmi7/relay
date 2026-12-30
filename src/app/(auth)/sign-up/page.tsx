import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { redirectIfSignedIn } from "@/server/redirects";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Create your Relay account and set up a workspace for your team.",
};

export default async function SignUpPage() {
  await redirectIfSignedIn();
  return <SignUpForm />;
}
