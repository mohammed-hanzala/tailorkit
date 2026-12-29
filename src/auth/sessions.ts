import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte, sql } from "drizzle-orm";
import type { Database } from "../db/client.ts";
import { sessions, users } from "../db/schema.ts";
import { GUEST_DAYS } from "./guests.ts";

export interface Session {
  userId: string;
  /** Null for guests. */
  email: string | null;
  /** When a guest's work is deleted. Null for accounts. */
  guestUntil: Date | null;
}

const SESSION_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

/** Only a hash is stored, so a leaked database can't be used to log in as someone. */
const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

/** Starts a session and returns the secret token for the browser to keep. */
export async function createSession(db: Database, userId: string): Promise<{ token: string; expiresAt: Date }> {
  await db.delete(sessions).where(lte(sessions.expiresAt, sql`now()`));
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

export async function findSession(db: Database, token: string): Promise<Session | undefined> {
  const [session] = await db
    .select({ userId: users.id, email: users.email, createdAt: users.createdAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, sql`now()`)));
  if (!session) return undefined;
  const { userId, email, createdAt } = session;
  if (email !== null) return { userId, email, guestUntil: null };

  const guestUntil = new Date(createdAt.getTime() + GUEST_DAYS * DAY);
  return guestUntil > new Date() ? { userId, email, guestUntil } : undefined;
}

export async function deleteSession(db: Database, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}
