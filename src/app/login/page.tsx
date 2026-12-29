import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "../../server/currentUser.ts";
import { logInAction } from "../account/actions.ts";
import { AuthLayout } from "../account/AuthLayout.tsx";
import { CredentialsForm } from "../account/CredentialsForm.tsx";
import { GuestButton } from "../account/GuestButton.tsx";

export const metadata: Metadata = { title: "Log in" };
export const dynamic = "force-dynamic";

export default async function LogInPage() {
  const session = await getSession();
  if (session && !session.guestUntil) redirect("/");
  return (
    <AuthLayout>
      <h1>Log in</h1>
      <p className="subtitle">Open your profile and applications.</p>
      {session && (
        <p className="notice">
          Logging in deletes what you made as a guest. To keep it, <Link href="/signup">create an account</Link> instead.
        </p>
      )}
      <CredentialsForm action={logInAction} submitLabel="Log in" />
      <p>New here? <Link href="/signup">Create an account</Link></p>
      {!session && <GuestButton />}
    </AuthLayout>
  );
}
