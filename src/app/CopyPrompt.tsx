"use client";

import { useState } from "react";

/** A button that copies a prompt for an AI chat, with a way to read it first. */
export function CopyPrompt({ prompt }: { prompt: string }) {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setMessage("Copied");
    } catch {
      setMessage("Copying was blocked. Select the prompt below and copy it yourself.");
    }
  }

  return (
    <>
      <button type="button" className="button" onClick={copy}>Copy prompt</button>{" "}
      <span role="status">{message}</span>
      <details>
        <summary>See the prompt</summary>
        <textarea readOnly value={prompt} rows={12} aria-label="Prompt" />
      </details>
    </>
  );
}
