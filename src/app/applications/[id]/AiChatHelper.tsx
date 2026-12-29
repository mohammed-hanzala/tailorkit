"use client";

import { useState } from "react";
import { ActionMessage } from "../../ActionMessage.tsx";
import { CopyPrompt } from "../../CopyPrompt.tsx";
import { analyzeAgain, importReplyAction } from "./actions.ts";
import { useAction } from "../../useAction.ts";

interface Props {
  id: string;
  prompt: string;
  /** The requirements shown now came from a pasted reply. */
  isImported: boolean;
}

export function AiChatHelper({ id, prompt, isImported }: Props) {
  const { run, isPending, result } = useAction();
  const [reply, setReply] = useState("");

  return (
    <details className="card ai-chat">
      <summary>Optional: get better results from a free AI chat</summary>
      <ol>
        <li>
          <p>
            Copy the prompt into any AI chat, such as ChatGPT or Claude. It includes the job description and your profile,
            but not your name or contact details. That chat’s own privacy terms apply.
          </p>
          <CopyPrompt prompt={prompt} />
        </li>
        <li>
          <label htmlFor="ai-reply">Paste the whole reply</label>
          <textarea id="ai-reply" rows={6} value={reply} onChange={(event) => setReply(event.target.value)} />
          <button
            type="button"
            className="button"
            disabled={isPending || !reply.trim()}
            onClick={() => run(() => importReplyAction(id, reply), () => setReply(""))}
          >
            {isPending ? "Checking…" : "Check and import"}
          </button>
          <p className="hint">
            This replaces the requirements above and adds wording suggestions to the Edit step. Nothing changes on your resume
            until you accept it.
          </p>
        </li>
      </ol>
      <ActionMessage {...result} />
      {isImported && (
        <button type="button" className="link" disabled={isPending} onClick={() => run(() => analyzeAgain(id))}>
          Go back to the built-in rules
        </button>
      )}
    </details>
  );
}
