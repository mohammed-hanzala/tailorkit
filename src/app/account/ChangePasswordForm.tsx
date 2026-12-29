"use client";

import { useActionState } from "react";
import { ActionMessage } from "../ActionMessage.tsx";
import { changePasswordAction } from "./actions.ts";

export function ChangePasswordForm({ email }: { email: string }) {
  const [state, submit, isPending] = useActionState(changePasswordAction, {});
  return (
    <form action={submit} className="card">
      {/* Tells password managers which login to update. */}
      <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
      <div className="field">
        <label htmlFor="currentPassword">Current password</label>
        <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
      </div>
      <div className="field">
        <label htmlFor="newPassword">New password</label>
        <input id="newPassword" name="newPassword" type="password" autoComplete="new-password" required />
      </div>
      <button className="button" disabled={isPending}>{isPending ? "Changing…" : "Change password"}</button>
      <ActionMessage {...state} />
    </form>
  );
}
