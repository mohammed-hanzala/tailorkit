"use server";

import { revalidatePath } from "next/cache";
import { getDatabase } from "../../db/client.ts";
import { saveProfile } from "../../db/profiles.ts";
import { profileSchema } from "../../profile/schema.ts";
import { getSession } from "../../server/currentUser.ts";
import { SIGNED_OUT } from "../signedOut.ts";

export type SaveResult = { ok: true; version: number } | { ok: false; message: string };

export async function saveProfileAction(
  input: unknown,
  expectedVersion: number,
): Promise<SaveResult> {
  const session = await getSession();
  if (!session) return { ok: false, message: SIGNED_OUT };
  // The editor checks this too, but anyone can call a server action directly.
  const profile = profileSchema.safeParse(input);
  if (!profile.success || !Number.isInteger(expectedVersion)) {
    return { ok: false, message: "Some fields aren't valid. Check the form and try again." };
  }

  const version = await saveProfile(await getDatabase(), session.userId, profile.data, expectedVersion);
  if (version === undefined) {
    return {
      ok: false,
      message: "This profile was changed in another tab. Reload the page to get the latest version.",
    };
  }
  revalidatePath("/", "layout");
  return { ok: true, version };
}
