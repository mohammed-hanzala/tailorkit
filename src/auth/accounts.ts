import { randomBytes } from "node:crypto";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/client.ts";
import { sessions, users } from "../db/schema.ts";
import { claimLocalData } from "../db/userData.ts";
import { hashPassword, passwordSchema, verifyPassword } from "./password.ts";

/** A problem to show to the user as it is. */
export class AccountError extends Error {}

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address."));

export const newAccountSchema = z.object({ email: emailSchema, password: passwordSchema });

const EMAIL_TAKEN = "There’s already an account with this email. Log in instead.";

const MAX_ATTEMPTS = 10;
const ATTEMPT_WINDOW = sql`interval '15 minutes'`;

interface SignUpOptions {
  /** Turns this guest into the new account, which keeps everything they made. */
  guestId?: string | undefined;
  /** Gives a new account the data from before there were accounts. Guests already have data of their own. */
  claimsLocalData?: boolean;
}

/** Creates an account and returns its user ID. */
export async function signUp(
  db: Database,
  { email, password }: z.infer<typeof newAccountSchema>,
  { guestId, claimsLocalData = false }: SignUpOptions = {},
): Promise<string> {
  const passwordHash = await hashPassword(password);
  if (guestId && (await upgradeGuest(db, guestId, email, passwordHash))) return guestId;

  return db.transaction(async (transaction) => {
    const [user] = await transaction
      .insert(users)
      .values({ email, passwordHash })
      .onConflictDoNothing()
      .returning({ id: users.id });
    if (!user) throw new AccountError(EMAIL_TAKEN);
    if (claimsLocalData) await claimLocalData(transaction, user.id);
    return user.id;
  });
}

/** Returns false if the guest is gone, for example because their time ran out. */
async function upgradeGuest(db: Database, guestId: string, email: string, passwordHash: string): Promise<boolean> {
  try {
    const upgraded = await db
      .update(users)
      .set({ email, passwordHash })
      .where(and(eq(users.id, guestId), isNull(users.email)))
      .returning({ id: users.id });
    return upgraded.length > 0;
  } catch (error) {
    if (isDuplicate(error)) throw new AccountError(EMAIL_TAKEN);
    throw error;
  }
}

const UNIQUE_VIOLATION = "23505";

const isDuplicate = (error: unknown) =>
  error instanceof Error && (error.cause as { code?: string } | undefined)?.code === UNIQUE_VIOLATION;

/**
 * Checks a password. The attempt is counted before checking, so that many guesses sent at once
 * can't get past the limit.
 */
async function checkPassword(db: Database, userId: string, password: string): Promise<boolean> {
  const windowHasPassed = lt(users.attemptsSince, sql`now() - ${ATTEMPT_WINDOW}`);
  const [user] = await db
    .update(users)
    .set({
      attempts: sql`case when ${windowHasPassed} then 1 else ${users.attempts} + 1 end`,
      attemptsSince: sql`case when ${windowHasPassed} then now() else ${users.attemptsSince} end`,
    })
    .where(and(eq(users.id, userId), or(lt(users.attempts, MAX_ATTEMPTS), windowHasPassed)))
    .returning({ passwordHash: users.passwordHash });
  if (!user) throw new AccountError("Too many attempts. Wait 15 minutes, then try again.");

  const isCorrect = user.passwordHash !== null && (await verifyPassword(password, user.passwordHash));
  if (isCorrect) await db.update(users).set({ attempts: 0 }).where(eq(users.id, userId));
  return isCorrect;
}

let unusedHash: Promise<string> | undefined;

/** Returns the user ID if the email and password are right. */
export async function logIn(db: Database, email: string, password: string): Promise<string> {
  const wrong = new AccountError("Wrong email or password.");
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()));
  if (!user) {
    // Takes as long as a real check, so response times don't reveal who has an account.
    unusedHash ??= hashPassword(randomBytes(16).toString("hex"));
    await verifyPassword(password, await unusedHash);
    throw wrong;
  }
  if (!(await checkPassword(db, user.id, password))) throw wrong;
  return user.id;
}

/** Sets a new password and logs out everywhere. */
async function setPassword(db: Database, userId: string, password: string): Promise<void> {
  const passwordHash = await hashPassword(password);
  await db.transaction(async (transaction) => {
    await transaction.update(users).set({ passwordHash, attempts: 0 }).where(eq(users.id, userId));
    await transaction.delete(sessions).where(eq(sessions.userId, userId));
  });
}

export async function changePassword(
  db: Database,
  userId: string,
  current: string,
  replacement: string,
): Promise<void> {
  if (!(await checkPassword(db, userId, current))) throw new AccountError("Your current password is wrong.");
  await setPassword(db, userId, replacement);
}

/** For whoever runs the app. Returns a new random password, or undefined if there is no such account. */
export async function resetPassword(db: Database, email: string): Promise<string | undefined> {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()));
  if (!user) return undefined;
  const password = randomBytes(15).toString("base64url");
  await setPassword(db, user.id, password);
  return password;
}
