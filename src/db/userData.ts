import { count, eq } from "drizzle-orm";
import type { Database } from "./client.ts";
import { applications, profiles, sessions, snapshots, users } from "./schema.ts";

/** Who data belonged to before there were accounts. */
const LOCAL_USER_ID = "local-user";

/** Every table with a `userId`. Versions come before the applications they belong to. */
const USER_TABLES = [snapshots, applications, profiles, sessions] as const;

/** Deletes an account and everything stored about its user, or nothing if any part fails. */
export async function deleteAccount(db: Database, userId: string): Promise<void> {
  await db.transaction(async (transaction) => {
    for (const table of USER_TABLES) {
      await transaction.delete(table).where(eq(table.userId, userId));
    }
    await transaction.delete(users).where(eq(users.id, userId));
  });
}

/** Deletes a user's profile and everything made with it. They stay logged in. */
export async function deleteProfileData(db: Database, userId: string): Promise<void> {
  await db.transaction(async (transaction) => {
    for (const table of [snapshots, applications, profiles]) {
      await transaction.delete(table).where(eq(table.userId, userId));
    }
  });
}

/** Whether there is data from before accounts that nobody has claimed. */
export async function hasLocalData(db: Database): Promise<boolean> {
  const counts = await Promise.all(
    [profiles, applications].map((table) =>
      db.select({ rows: count() }).from(table).where(eq(table.userId, LOCAL_USER_ID)),
    ),
  );
  return counts.some(([result]) => result!.rows > 0);
}

/** Gives a new account the data from before there were accounts. */
export async function claimLocalData(db: Database, userId: string): Promise<void> {
  // Saved versions follow their application.
  for (const table of [profiles, applications]) {
    await db.update(table).set({ userId }).where(eq(table.userId, LOCAL_USER_ID));
  }
}
