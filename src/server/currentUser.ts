import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSession, deleteSession, findSession, type Session } from "../auth/sessions.ts";
import { getDatabase } from "../db/client.ts";

const COOKIE = "session";

/** Who is logged in, if anyone. Cached for the current request. */
export const getSession = cache(async (): Promise<Session | undefined> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? findSession(await getDatabase(), token) : undefined;
});

/** The logged-in user's ID. Sends everyone else to the login page. */
export async function requireUserId(): Promise<string> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session.userId;
}

/** Logs this browser in. Any session it already had ends. */
export async function startSession(userId: string): Promise<void> {
  await endSession();
  const { token, expiresAt } = await createSession(await getDatabase(), userId);
  (await cookies()).set(COOKIE, token, {
    expires: expiresAt,
    httpOnly: true,
    sameSite: "lax",
    // Development has no HTTPS.
    secure: process.env.NODE_ENV === "production",
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return;
  await deleteSession(await getDatabase(), token);
  store.delete(COOKIE);
}
