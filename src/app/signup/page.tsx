import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDatabase, usesLocalDatabase } from "../../db/client.ts";
import { hasLocalData } from "../../db/userData.ts";
import { getSession } from "../../server/currentUser.ts";
import { signUpAction } from "../account/actions.ts";
import { AuthLayout } from "../account/AuthLayout.tsx";
import { CredentialsForm } from "../account/CredentialsForm.tsx";
import { GuestButton } from "../account/GuestButton.tsx";

export const metadata: Metadata = { title: "Create an account" };
export const dynamic = "force-dynamic";

export default async function SignUpPage() {
  const session = await getSession();
  if (session && !session.guestUntil) redirect("/");
  const claimsLocalData = !session && usesLocalDatabase() && (await hasLocalData(await getDatabase()));
  return (
    <AuthLayout>
      <h1>Create an account</h1>
      <p className="subtitle">
        {session
          ? "Everything you’ve made as a guest moves into it."
          : "Keep your profile once and tailor it to every job."}
      </p>
      {claimsLocalData && (
        <p className="notice">
          This computer has a profile or applications from before accounts were added. They’ll move into this account.
        </p>
      )}
      <CredentialsForm action={signUpAction} submitLabel="Create account" isNewAccount />
      <p>Already have an account? <Link href="/login">Log in</Link></p>
      {!session && <GuestButton />}
    </AuthLayout>
  );
}
