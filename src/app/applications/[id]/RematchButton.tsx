"use client";

import { useActionState } from "react";
import { rematchAction, type FormState } from "../actions.ts";

export function RematchButton({ id }: { id: string }) {
  const [state, rematch, isPending] = useActionState<FormState>(() => rematchAction(id), {});
  return (
    <form action={rematch} className="notice">
      <span>Your profile has changed since this comparison.</span>{" "}
      <button className="button small" disabled={isPending}>
        {isPending ? "Comparing…" : "Compare again"}
      </button>
      {state.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}
