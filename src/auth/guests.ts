import { and, eq, isNull, lte, sql } from "drizzle-orm";
import type { Database } from "../db/client.ts";
import { users } from "../db/schema.ts";
import { deleteAccount } from "../db/userData.ts";

/*
 * A guest is a user without an email and password. Signing up adds them, so nothing has to be moved.
 */

export const GUEST_DAYS = 7;

const isGuest = isNull(users.email);

export async function createGuest(db: Database): Promise<string> {
  const [guest] = await db.insert(users).values({}).returning({ id: users.id });
  return guest!.id;
}

/** Deletes a guest and everything they made. Does nothing if they have signed up. */
export async function deleteGuest(db: Database, userId: string): Promise<void> {
  await db.transaction(async (transaction) => {
    // Locking the row stops them from signing up halfway through.
    const [guest] = await transaction
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, userId), isGuest))
      .for("update");
    if (guest) await deleteAccount(transaction, guest.id);
  });
}

/** Deletes guests whose time is up. Returns how many there were. */
export async function deleteExpiredGuests(db: Database): Promise<number> {
  const expired = await db
    .select({ id: users.id })
    .from(users)
    .where(and(isGuest, lte(users.createdAt, sql`now() - make_interval(days => ${GUEST_DAYS})`)));
  for (const { id } of expired) await deleteGuest(db, id);
  return expired.length;
}
