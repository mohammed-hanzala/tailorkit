"use client";

import { useState } from "react";
import { ActionMessage } from "./ActionMessage.tsx";
import type { ActionResult } from "./actionResult.ts";
import { useAction } from "./useAction.ts";

interface Props {
  /** Names what is deleted, for screen readers. */
  label: string;
  /** What the button says. */
  text?: string;
  question: string;
  action: () => Promise<ActionResult>;
}

/** Asks for confirmation in place before deleting. */
export function DeleteButton({ label, text = "Delete", question, action }: Props) {
  const { run, isPending, result } = useAction();
  const [isConfirming, setIsConfirming] = useState(false);

  if (!isConfirming) {
    return (
      <button type="button" className="button ghost danger small" aria-label={label} onClick={() => setIsConfirming(true)}>{text}</button>
    );
  }
  return (
    <span className="delete-confirmation" role="group" aria-label={question}>
      {question}
      <button type="button" className="button small danger" disabled={isPending} onClick={() => run(action)}>
        {isPending ? "Deleting…" : "Delete"}
      </button>
      <button type="button" className="button small" autoFocus onClick={() => setIsConfirming(false)}>Keep</button>
      <ActionMessage {...result} />
    </span>
  );
}
