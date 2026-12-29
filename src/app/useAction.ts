"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "./actionResult.ts";

/** Runs server actions one at a time, keeping the latest result for display. */
export function useAction() {
  const [result, setResult] = useState<ActionResult>({});
  const [isPending, startTransition] = useTransition();

  const run = <Result extends ActionResult>(action: () => Promise<Result>, onSuccess?: (result: Result) => void) =>
    startTransition(async () => {
      try {
        const next = await action();
        setResult(next);
        if (!next.error) onSuccess?.(next);
      } catch (error) {
        // Going to another page, such as the login page, works by throwing.
        unstable_rethrow(error);
        setResult({ error: "That didn’t work. Check that the app is still running, then try again." });
      }
    });

  return { run, isPending, result };
}
