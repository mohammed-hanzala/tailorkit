"use client";

import { useActionState, useState } from "react";
import { ActionMessage } from "../ActionMessage.tsx";
import type { ActionResult } from "../actionResult.ts";

interface Props {
  action: (state: ActionResult, form: FormData) => Promise<ActionResult>;
  submitLabel: string;
  isNewAccount?: boolean;
}

export function CredentialsForm({ action, submitLabel, isNewAccount = false }: Props) {
  const [state, submit, isPending] = useActionState(action, {});
  // Controlled, because React clears form fields after an action, even one that failed.
  const [email, setEmail] = useState("");

  return (
    <form action={submit} className="card">
      <div className="field">
        <label htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={isNewAccount ? "new-password" : "current-password"}
          required
          aria-describedby={isNewAccount ? "password-hint" : undefined}
        />
        {isNewAccount && (
          <p id="password-hint" className="hint">
            At least 10 characters. A few random words work well.
          </p>
        )}
      </div>
      <button className="button primary" disabled={isPending}>{isPending ? "One moment…" : submitLabel}</button>
      <ActionMessage {...state} />
    </form>
  );
}
