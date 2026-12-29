"use client";

import { useActionState, useState } from "react";
import { ActionMessage } from "../ActionMessage.tsx";
import { deleteAccountAction } from "./actions.ts";
import { CONFIRMATION } from "./confirmation.ts";

export function DeleteAccountForm() {
  const [state, submit, isPending] = useActionState(deleteAccountAction, {});
  const [confirmation, setConfirmation] = useState("");
  return (
    <form action={submit}>
      <label htmlFor="confirmation">Type {CONFIRMATION} to confirm</label>
      <div className="inline-form">
        <input
          id="confirmation"
          name="confirmation"
          value={confirmation}
          autoComplete="off"
          onChange={(event) => setConfirmation(event.target.value)}
        />
        <button className="button danger" disabled={isPending || confirmation !== CONFIRMATION}>
          {isPending ? "Deleting…" : "Delete everything"}
        </button>
      </div>
      <ActionMessage {...state} />
    </form>
  );
}
