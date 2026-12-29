"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createGuest } from "../../auth/guests.ts";
import { getDatabase } from "../../db/client.ts";
import { getSession, startSession } from "../../server/currentUser.ts";

export async function continueAsGuestAction(): Promise<void> {
  // Someone who already has a session, perhaps in another tab, keeps it.
  if (!(await getSession())) await startSession(await createGuest(await getDatabase()));
  revalidatePath("/", "layout");
  redirect("/");
}
