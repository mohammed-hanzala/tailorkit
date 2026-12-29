import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { listApplications } from "../../db/applications.ts";
import { getDatabase } from "../../db/client.ts";
import { countVersions } from "../../db/versions.ts";
import { getSession } from "../../server/currentUser.ts";
import { countLabel } from "../countLabel.ts";
import { ChangePasswordForm } from "./ChangePasswordForm.tsx";
import { DeleteAccountForm } from "./DeleteAccountForm.tsx";

export const metadata: Metadata = { title: "Account" };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const { userId, email } = session;
  const isGuest = email === null;
  const db = await getDatabase();
  const [applications, versionCounts] = await Promise.all([listApplications(db, userId), countVersions(db, userId)]);
  const jobs = applications.filter(({ kind }) => kind === "job");
  const versions = [...versionCounts.values()].reduce((total, count) => total + count, 0);

  return (
    <>
      <h1>Account</h1>
      <p className="subtitle account-email">
        {isGuest ? "You’re using TailorKit as a guest." : <>Logged in as <strong>{email}</strong></>}
      </p>

      {isGuest ? (
        <section className="settings" aria-labelledby="signup-heading">
          <div>
            <h2 id="signup-heading">Keep your work</h2>
            <p className="hint">Everything you’ve made moves into your account.</p>
          </div>
          <div className="card">
            <Link href="/signup" className="button primary">Create an account</Link>
          </div>
        </section>
      ) : (
        <section className="settings" aria-labelledby="password-heading">
          <div>
            <h2 id="password-heading">Change password</h2>
            <p className="hint">This logs out every other browser.</p>
          </div>
          <ChangePasswordForm email={email} />
        </section>
      )}

      <section className="settings" aria-labelledby="delete-heading">
        <div>
          <h2 id="delete-heading">{isGuest ? "Delete my guest data" : "Delete account and all data"}</h2>
          <p className="hint">It can’t be undone. PDFs you’ve already downloaded stay where you saved them.</p>
        </div>
        <div className="card danger-zone">
          <p>This permanently deletes:</p>
          <ul>
            <li>{isGuest ? "Your profile" : "Your login and profile"}</li>
            <li>{countLabel(jobs.length, "application")}, with every answer and edit</li>
            {jobs.length < applications.length && <li>Your general resume</li>}
            <li>{countLabel(versions, "saved resume version")}</li>
          </ul>
          <DeleteAccountForm />
        </div>
      </section>
    </>
  );
}
