import type { Metadata } from "next";
import { getDatabase } from "../../db/client.ts";
import { findProfile } from "../../db/profiles.ts";
import { emptyProfile } from "../../profile/schema.ts";
import { requireUserId } from "../../server/currentUser.ts";
import { ExampleNotice } from "./ExampleNotice.tsx";
import { ProfileEditor } from "./ProfileEditor.tsx";

export const metadata: Metadata = { title: "Master profile" };
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const stored = await findProfile(await getDatabase(), await requireUserId());
  return (
    <>
      {stored && <ExampleNotice profile={stored.data} />}
      <ProfileEditor initialProfile={stored?.data ?? emptyProfile} initialVersion={stored?.version ?? 0} />
    </>
  );
}
