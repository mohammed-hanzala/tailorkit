"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDatabase } from "../../db/client.ts";
import { findProfile, saveProfile } from "../../db/profiles.ts";
import { deleteProfileData } from "../../db/userData.ts";
import { requireUserId } from "../../server/currentUser.ts";
import { loadExampleProfile } from "../../server/exampleProfile.ts";
import type { ActionResult } from "../actionResult.ts";

/** Starts with the made-up profile. It never replaces one that exists. */
export async function addExampleProfileAction(): Promise<void> {
  const userId = await requireUserId();
  await saveProfile(await getDatabase(), userId, await loadExampleProfile(), 0);
  revalidatePath("/", "layout");
  redirect("/");
}

/** Deletes the example and everything made with it, but never a profile with someone else's name on it. */
export async function clearExampleAction(): Promise<ActionResult> {
  const db = await getDatabase();
  const userId = await requireUserId();
  const [profile, example] = await Promise.all([findProfile(db, userId), loadExampleProfile()]);
  if (profile && profile.data.name !== example.name) {
    return { error: "This profile has your name on it now, so it wasn’t deleted. Reload the page." };
  }
  await deleteProfileData(db, userId);
  revalidatePath("/", "layout");
  redirect("/");
}
