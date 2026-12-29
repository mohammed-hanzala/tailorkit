import { and, eq, sql } from "drizzle-orm";
import { addSkill, type ListedSkill } from "../profile/addSkill.ts";
import { profileSchema, type Profile } from "../profile/schema.ts";
import type { Database } from "./client.ts";
import { profiles } from "./schema.ts";

export interface StoredProfile {
  data: Profile;
  version: number;
}

export async function findProfile(db: Database, userId: string): Promise<StoredProfile | undefined> {
  const [row] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  return row && { data: profileSchema.parse(row.data), version: row.version };
}

/**
 * Saves the profile if nobody else has saved since `expectedVersion` (0 for a new profile).
 * Returns the new version, or undefined if there was a conflicting save.
 */
export async function saveProfile(
  db: Database,
  userId: string,
  data: Profile,
  expectedVersion: number,
): Promise<number | undefined> {
  const [row] =
    expectedVersion === 0
      ? await db
          .insert(profiles)
          .values({ userId, data })
          .onConflictDoNothing()
          .returning({ version: profiles.version })
      : await db
          .update(profiles)
          .set({ data, version: sql`${profiles.version} + 1`, updatedAt: new Date() })
          .where(and(eq(profiles.userId, userId), eq(profiles.version, expectedVersion)))
          .returning({ version: profiles.version });
  return row?.version;
}

/**
 * Adds a skill to the profile. Returns the version before and after, which are the same if it was
 * already listed, or undefined if there is no profile.
 */
export async function addProfileSkill(
  db: Database,
  userId: string,
  skill: ListedSkill,
): Promise<{ before: number; after: number } | undefined> {
  return db.transaction(async (transaction) => {
    const [row] = await transaction.select().from(profiles).where(eq(profiles.userId, userId)).for("update");
    if (!row) return undefined;

    const { version: before } = row;
    const data = profileSchema.parse(row.data);
    const updated = addSkill(data, skill);
    if (updated === data) return { before, after: before };
    return { before, after: (await saveProfile(transaction, userId, updated, before))! };
  });
}
