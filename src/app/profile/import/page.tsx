import type { Metadata } from "next";
import { getDatabase } from "../../../db/client.ts";
import { findProfile } from "../../../db/profiles.ts";
import { requireUserId } from "../../../server/currentUser.ts";
import { ResumeImport } from "./ResumeImport.tsx";

export const metadata: Metadata = { title: "Import a resume" };
export const dynamic = "force-dynamic";

export default async function ImportPage() {
  const stored = await findProfile(await getDatabase(), await requireUserId());
  return <ResumeImport current={stored && { profile: stored.data, version: stored.version }} />;
}
