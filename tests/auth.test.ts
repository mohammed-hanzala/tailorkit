import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import { changePassword, logIn, newAccountSchema, resetPassword, signUp } from "../src/auth/accounts.ts";
import { hashPassword, verifyPassword } from "../src/auth/password.ts";
import { createGuest, deleteExpiredGuests, deleteGuest } from "../src/auth/guests.ts";
import { createSession, deleteSession, findSession } from "../src/auth/sessions.ts";
import { createApplication, findApplication } from "../src/db/applications.ts";
import { openLocalDatabase, type Database } from "../src/db/client.ts";
import { findProfile, saveProfile } from "../src/db/profiles.ts";
import { sessions, users } from "../src/db/schema.ts";
import { hasLocalData } from "../src/db/userData.ts";
import { findVersionPdf, saveVersion } from "../src/db/versions.ts";
import { emptyProfile } from "../src/profile/schema.ts";

let db: Database;
const password = "correct horse battery";

beforeAll(async () => {
  db = await openLocalDatabase();
});

async function newUser() {
  const email = `${randomUUID()}@example.com`;
  return { email, id: await signUp(db, { email, password }) };
}

describe("passwords", () => {
  test("are stored as salted hashes", async () => {
    const [first, second] = await Promise.all([hashPassword(password), hashPassword(password)]);
    expect(first).not.toContain(password);
    expect(first).not.toBe(second);
    expect(await verifyPassword(password, first)).toBe(true);
    expect(await verifyPassword("Correct horse battery", first)).toBe(false);
  });

  test("work however accented letters were typed", async () => {
    expect(await verifyPassword("cafe\u0301 au lait", await hashPassword("caf\u00e9 au lait"))).toBe(true);
  });
});

describe("accounts", () => {
  test("need a real email and a long enough password", () => {
    const isValid = (email: string, value: string) => newAccountSchema.safeParse({ email, password: value }).success;
    expect(isValid("ann@example.com", password)).toBe(true);
    expect(isValid("ann", password)).toBe(false);
    expect(isValid("ann@example.com", "short")).toBe(false);
    expect(newAccountSchema.parse({ email: " Ann@Example.com ", password }).email).toBe("ann@example.com");
  });

  test("can't share an email", async () => {
    const { email } = await newUser();
    await expect(signUp(db, { email, password })).rejects.toThrow("already an account");
  });

  test("log in with the right password only, without revealing which part was wrong", async () => {
    const { email, id } = await newUser();
    expect(await logIn(db, ` ${email.toUpperCase()} `, password)).toBe(id);
    await expect(logIn(db, email, "wrong password")).rejects.toThrow("Wrong email or password.");
    await expect(logIn(db, "nobody@example.com", password)).rejects.toThrow("Wrong email or password.");
  });

  test("allow 10 guesses in 15 minutes, even when sent all at once", async () => {
    const { email, id } = await newUser();
    const guesses = await Promise.allSettled(Array.from({ length: 14 }, () => logIn(db, email, "wrong password")));
    const messages = guesses.map((guess) => (guess.status === "rejected" ? String(guess.reason.message) : "logged in"));
    expect(messages.filter((message) => message.startsWith("Wrong"))).toHaveLength(10);
    await expect(logIn(db, email, password)).rejects.toThrow("Too many attempts");

    await db.update(users).set({ attemptsSince: sql`now() - interval '16 minutes'` }).where(eq(users.id, id));
    expect(await logIn(db, email, password)).toBe(id);
  });
});

describe("sessions", () => {
  test("identify the user until they log out, and the token itself isn't stored", async () => {
    const { email, id } = await newUser();
    const { token } = await createSession(db, id);
    expect(await findSession(db, token)).toEqual({ userId: id, email, guestUntil: null });
    expect(await findSession(db, `${token}x`)).toBeUndefined();
    const [stored] = await db.select().from(sessions).where(eq(sessions.userId, id));
    expect(JSON.stringify(stored)).not.toContain(token);

    await deleteSession(db, token);
    expect(await findSession(db, token)).toBeUndefined();
  });

  test("expire", async () => {
    const { id } = await newUser();
    const { token } = await createSession(db, id);
    await db.update(sessions).set({ expiresAt: sql`now()` }).where(eq(sessions.userId, id));
    expect(await findSession(db, token)).toBeUndefined();
  });

  test("all end when the password changes", async () => {
    const { email, id } = await newUser();
    const { token } = await createSession(db, id);
    await expect(changePassword(db, id, "wrong password", "a brand new password")).rejects.toThrow("wrong");
    expect(await findSession(db, token)).toBeDefined();

    await changePassword(db, id, password, "a brand new password");
    expect(await findSession(db, token)).toBeUndefined();
    expect(await logIn(db, email, "a brand new password")).toBe(id);

    const replacement = (await resetPassword(db, email))!;
    expect(await logIn(db, email, replacement)).toBe(id);
    expect(await resetPassword(db, "nobody@example.com")).toBeUndefined();
  });
});

describe("guests", () => {
  const setAge = (id: string, age: string) =>
    db.update(users).set({ createdAt: sql`now() - ${age}::interval` }).where(eq(users.id, id));

  /** A guest with a profile, an application and a saved version. */
  async function newGuest() {
    const id = await createGuest(db);
    await saveProfile(db, id, { ...emptyProfile, name: "Grace" }, 0);
    const applicationId = await createApplication(db, id, {
      jobTitle: "Engineer",
      company: null,
      jobDescription: "Text",
      analysis: { provider: "fake", matches: [], unverifiedCount: 0 },
      profileVersion: 1,
    });
    const content = { resume: { ...emptyProfile, name: "Grace" }, templateId: "classic", templateVersion: 1 };
    const versionId = (await saveVersion(db, id, applicationId, content, new Uint8Array([3, 4])))!;
    return { id, applicationId, versionId };
  }

  test("have a session that ends after 7 days", async () => {
    const id = await createGuest(db);
    const { token } = await createSession(db, id);
    const session = (await findSession(db, token))!;
    expect(session).toMatchObject({ userId: id, email: null });
    expect((session.guestUntil!.getTime() - Date.now()) / 86_400_000).toBeCloseTo(7, 2);

    await setAge(id, "7 days");
    expect(await findSession(db, token)).toBeUndefined();
  });

  test("keep everything when they sign up", async () => {
    const { id, applicationId, versionId } = await newGuest();
    const email = `${randomUUID()}@example.com`;
    expect(await signUp(db, { email, password }, { guestId: id, claimsLocalData: true })).toBe(id);
    expect(await logIn(db, email, password)).toBe(id);
    expect((await findProfile(db, id))!.data.name).toBe("Grace");
    expect(await findApplication(db, id, applicationId)).toBeDefined();
    expect([...(await findVersionPdf(db, id, applicationId, versionId))!]).toEqual([3, 4]);

    // They are no longer a guest, however old the account gets.
    await setAge(id, "30 days");
    await deleteExpiredGuests(db);
    await deleteGuest(db, id);
    expect(await findProfile(db, id)).toBeDefined();
    const { token } = await createSession(db, id);
    expect(await findSession(db, token)).toEqual({ userId: id, email, guestUntil: null });
  });

  test("stay guests if the email is taken", async () => {
    const { email } = await newUser();
    const { id } = await newGuest();
    await expect(signUp(db, { email, password }, { guestId: id })).rejects.toThrow("already an account");
    const { token } = await createSession(db, id);
    expect((await findSession(db, token))!.guestUntil).not.toBeNull();
    expect(await findProfile(db, id)).toBeDefined();
  });

  test("can't be used to take over an account", async () => {
    const { email, id } = await newUser();
    const other = await signUp(db, { email: `${randomUUID()}@example.com`, password: "another password" }, { guestId: id });
    expect(other).not.toBe(id);
    expect(await logIn(db, email, password)).toBe(id);
  });

  test("are deleted with all their work after 7 days, and not before", async () => {
    const [expired, recent] = [await newGuest(), await newGuest()];
    await setAge(expired.id, "7 days");
    await setAge(recent.id, "6 days 23 hours");
    expect(await deleteExpiredGuests(db)).toBe(1);

    expect(await findProfile(db, expired.id)).toBeUndefined();
    expect(await findApplication(db, expired.id, expired.applicationId)).toBeUndefined();
    expect(await findVersionPdf(db, expired.id, expired.applicationId, expired.versionId)).toBeUndefined();
    expect(await db.select().from(users).where(eq(users.id, expired.id))).toEqual([]);
    expect(await findProfile(db, recent.id)).toBeDefined();
  });
});

test("data from before accounts moves to the account that claims it, and only once", async () => {
  const content = { resume: { ...emptyProfile, name: "Ada" }, templateId: "classic", templateVersion: 1 };
  await saveProfile(db, "local-user", { ...emptyProfile, name: "Ada" }, 0);
  const applicationId = await createApplication(db, "local-user", {
    jobTitle: "Engineer",
    company: null,
    jobDescription: "Text",
    analysis: { provider: "fake", matches: [], unverifiedCount: 0 },
    profileVersion: 1,
  });
  const versionId = (await saveVersion(db, "local-user", applicationId, content, new Uint8Array([1, 2])))!;

  const stranger = await newUser();
  expect(await findProfile(db, stranger.id)).toBeUndefined();
  expect(await hasLocalData(db)).toBe(true);

  const claim = () => signUp(db, { email: `${randomUUID()}@example.com`, password }, { claimsLocalData: true });
  const owner = await claim();
  expect((await findProfile(db, owner))!.data.name).toBe("Ada");
  expect(await findApplication(db, owner, applicationId)).toBeDefined();
  expect([...(await findVersionPdf(db, owner, applicationId, versionId))!]).toEqual([1, 2]);
  expect(await hasLocalData(db)).toBe(false);
  expect(await findProfile(db, await claim())).toBeUndefined();
});
