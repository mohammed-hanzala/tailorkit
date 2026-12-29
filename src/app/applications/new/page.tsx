import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDatabase } from "../../../db/client.ts";
import { findProfile } from "../../../db/profiles.ts";
import { requireUserId } from "../../../server/currentUser.ts";
import { ApplicationForm } from "./ApplicationForm.tsx";

export const metadata: Metadata = { title: "New application" };
export const dynamic = "force-dynamic";

export default async function NewApplicationPage() {
  if (!(await findProfile(await getDatabase(), await requireUserId()))) redirect("/");
  return (
    <>
      <h1>New application</h1>
      <p className="subtitle">Paste the whole advert. You’ll check what TailorKit finds before anything goes on your resume.</p>
      <ApplicationForm />
    </>
  );
}
