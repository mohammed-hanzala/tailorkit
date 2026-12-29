import { deleteExpiredGuests } from "../auth/guests.ts";
import { getDatabase } from "../db/client.ts";

const HOUR = 60 * 60 * 1000;

let lastRun = 0;

/** Deletes expired guests, at most once an hour. Meant to run after a response, so nobody waits for it. */
export async function cleanUpGuests(): Promise<void> {
  if (Date.now() - lastRun < HOUR) return;
  lastRun = Date.now();
  try {
    await deleteExpiredGuests(await getDatabase());
  } catch (error) {
    console.error("Expired guests couldn't be deleted. Trying again in an hour.", error);
  }
}
