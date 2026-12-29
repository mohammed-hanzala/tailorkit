"use client";

import { useState } from "react";
import type { Concern } from "../../../../tailoring/factCheck.ts";
import { needsConfirming, type ReviewLine } from "../../../../tailoring/review.ts";
import { ActionMessage } from "../../../ActionMessage.tsx";
import { confirmEdit, dismissSuggestion, saveEdit, setHidden } from "../actions.ts";
import { Icon } from "../../../Icon.tsx";
import { useAction } from "../../../useAction.ts";
import { Diff } from "./Diff.tsx";

interface Props {
  applicationId: string;
  line: ReviewLine;
  /** The last printed row, if it holds only a word or two. */
  shortEnding: string | undefined;
}

export function LineEditor({ applicationId, line, shortEnding }: Props) {
  const { id, text, current, isHidden, isEdited, concerns, reasons, suggestion } = line;
  const { run, isPending, result } = useAction();
  const [draft, setDraft] = useState<string>();
  const save = (next: string) => run(() => saveEdit(applicationId, id, next), () => setDraft(undefined));

  return (
    <li className={isHidden ? "line hidden-line" : "line"} aria-busy={isPending}>
      <input
        type="checkbox"
        checked={!isHidden}
        aria-label={`Show on resume: ${current}`}
        onChange={() => run(() => setHidden(applicationId, id, !isHidden))}
      />
      <div>
        {draft !== undefined ? (
          <div className="draft">
            <textarea value={draft} aria-label="New wording" autoFocus maxLength={1000} onChange={(event) => setDraft(event.target.value)} />
            <button type="button" className="button small primary" disabled={isPending} onClick={() => save(draft)}>Save</button>{" "}
            <button type="button" className="button small" onClick={() => setDraft(undefined)}>Cancel</button>
          </div>
        ) : (
          <>
            <div className="line-text">
              {isEdited ? <Diff before={text} after={current} /> : <p>{current}</p>}
              <button type="button" className="button ghost small" aria-label={`Edit: ${current}`} onClick={() => setDraft(current)}>
                <Icon name="pencil" />
                Edit
              </button>
            </div>
            <div className="line-actions">
              {isEdited && <button type="button" className="link" onClick={() => save(text)}>Undo changes</button>}
              {reasons.length > 0 && <span className="relevant">Relevant to {reasons.join(", ")}</span>}
              {shortEnding && !isHidden && (
                <span className="hint">Its last row is only “{shortEnding}”. Cut a word or two to save a row.</span>
              )}
            </div>
          </>
        )}

        {isEdited && draft === undefined && <Concerns concerns={concerns} />}
        {needsConfirming(line) && draft === undefined && (
          <button type="button" className="button small" disabled={isPending} onClick={() => run(() => confirmEdit(applicationId, id, current))}>
            Yes, this is all true
          </button>
        )}

        {suggestion && !isHidden && draft === undefined && (
          <div className="suggestion">
            <h4>{suggestion.source === "ai" ? "Suggested by your AI chat" : "Suggested wording"}</h4>
            <Diff before={current} after={suggestion.text} />
            <Concerns concerns={suggestion.concerns} />
            <button type="button" className="button small primary" disabled={isPending} onClick={() => save(suggestion.text)}>Use this</button>{" "}
            <button type="button" className="button small ghost" disabled={isPending} onClick={() => run(() => dismissSuggestion(applicationId, suggestion.text))}>
              Dismiss
            </button>
          </div>
        )}
        <ActionMessage {...result} />
      </div>
    </li>
  );
}

function Concerns({ concerns }: { concerns: Concern[] }) {
  if (concerns.length === 0) return null;
  return (
    <ul className="concerns">
      {concerns.map(({ level, message }) => <li key={message} className={level}>{message}</li>)}
    </ul>
  );
}
