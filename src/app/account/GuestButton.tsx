"use client";

import { useFormStatus } from "react-dom";
import { continueAsGuestAction } from "./guestActions.ts";

export function GuestButton() {
  return (
    <form action={continueAsGuestAction} className="guest-option">
      <p className="or">or</p>
      <Submit />
      <p className="hint">Everything works. Your work is kept for 7 days unless you create an account.</p>
    </form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return <button className="button" disabled={pending}>{pending ? "One moment…" : "Try it without an account"}</button>;
}
