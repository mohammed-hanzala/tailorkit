"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AccountError, changePassword, logIn, newAccountSchema, signUp } from "../../auth/accounts.ts";
import { deleteGuest } from "../../auth/guests.ts";
import { passwordSchema } from "../../auth/password.ts";
import { getDatabase, usesLocalDatabase } from "../../db/client.ts";
import { deleteAccount } from "../../db/userData.ts";
import { endSession, getSession, requireUserId, startSession } from "../../server/currentUser.ts";
import type { ActionResult } from "../actionResult.ts";
import { CONFIRMATION } from "./confirmation.ts";

/*
 * Passwords arrive as form data on purpose: `next dev` prints other kinds of argument to its log.
 */

/** The current guest's ID, if this is a guest and not an account. */
async function findGuestId(): Promise<string | undefined> {
  const session = await getSession();
  return session?.guestUntil ? session.userId : undefined;
}

const read = (form: FormData, name: string) => String(form.get(name) ?? "");

function toResult(error: unknown): ActionResult {
  if (error instanceof AccountError) return { error: error.message };
  throw error;
}

export async function signUpAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const input = newAccountSchema.safeParse({ email: read(form, "email"), password: read(form, "password") });
  if (!input.success) return { error: input.error.issues[0]!.message };
  try {
    // On a shared server, a stranger could sign up first and be given someone's data.
    const options = { guestId: await findGuestId(), claimsLocalData: usesLocalDatabase() };
    await startSession(await signUp(await getDatabase(), input.data, options));
  } catch (error) {
    return toResult(error);
  }
  revalidatePath("/", "layout");
  redirect("/?new-account");
}

export async function logInAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const password = read(form, "password");
  if (!passwordSchema.safeParse(password).success) return { error: "Wrong email or password." };
  try {
    const db = await getDatabase();
    const guestId = await findGuestId();
    await startSession(await logIn(db, read(form, "email"), password));
    // Nobody could open it again. The login page says so beforehand.
    if (guestId) await deleteGuest(db, guestId);
  } catch (error) {
    return toResult(error);
  }
  revalidatePath("/", "layout");
  redirect("/");
}

export async function logOutAction(): Promise<void> {
  await endSession();
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function changePasswordAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const password = passwordSchema.safeParse(read(form, "newPassword"));
  if (!password.success) return { error: password.error.issues[0]!.message };
  try {
    await changePassword(await getDatabase(), userId, read(form, "currentPassword"), password.data);
  } catch (error) {
    return toResult(error);
  }
  // Changing it logged out every browser, including this one.
  await startSession(userId);
  return { message: "Password changed. Other browsers have been logged out." };
}

export async function deleteAccountAction(_state: ActionResult, form: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  if (read(form, "confirmation") !== CONFIRMATION) return { error: `Type ${CONFIRMATION} to confirm.` };
  await deleteAccount(await getDatabase(), userId);
  await endSession();
  revalidatePath("/", "layout");
  redirect("/signup");
}
