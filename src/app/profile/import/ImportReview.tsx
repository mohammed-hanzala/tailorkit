"use client";

import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { buildImportPrompt, readImportReply } from "../../../assistant/importChat.ts";
import { ReplyError } from "../../../assistant/readJson.ts";
import { findAddedTexts, findUnplacedLines } from "../../../import/compare.ts";
import type { ImportedResume } from "../../../import/readResume.ts";
import { reuseIds } from "../../../import/reuseIds.ts";
import type { Profile } from "../../../profile/schema.ts";
import { countLabel } from "../../countLabel.ts";
import { CopyPrompt } from "../../CopyPrompt.tsx";
import { ErrorsContext } from "../fields.tsx";
import { ProfileFields } from "../ProfileFields.tsx";
import { useProfileForm } from "../useProfileForm.ts";
import type { CurrentProfile } from "./ResumeImport.tsx";

interface Props {
  imported: ImportedResume;
  current: CurrentProfile | undefined;
  onRestart: () => void;
}

/** Shows the original beside the sorted profile, so the user can check and correct it. */
export function ImportReview({ imported, current, onRestart }: Props) {
  const router = useRouter();
  const withKnownIds = (profile: Profile) => (current ? reuseIds(profile, current.profile) : profile);
  const [initialProfile] = useState(() => withKnownIds(imported.profile));
  const { profile, set, errors, status, isSaving, save, form } = useProfileForm(initialProfile, current?.version ?? 0, {
    isSaved: false,
  });
  const [mayReplace, setMayReplace] = useState(!current);
  const [chat, setChat] = useState<{ round: number; added: string[] }>({ round: 0, added: [] });

  function applyReply(sorted: Profile) {
    set(withKnownIds({ ...sorted, summary: sorted.summary }));
    setChat(({ round }) => ({ round: round + 1, added: findAddedTexts(imported.text, sorted) }));
  }

  return (
    <div className="import-review">
      <h1>Check your details</h1>
      <p className="subtitle import-intro">Compare this with your resume and fix anything that landed in the wrong place. Nothing is saved yet.</p>
      <ErrorsContext value={errors}>
        <form
          ref={form}
          className="editor"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            if (await save()) router.push(current ? "/profile" : "/");
          }}
        >
          <div className="import-columns">
            <SourceText text={imported.text} profile={profile} />
            <div>
              {chat.added.length > 0 && (
                <div className="notice" role="alert">
                  <strong>The AI chat added wording that isn’t in your resume.</strong> Correct or remove it:
                  <ul>{chat.added.map((text) => <li key={text}>{text}</li>)}</ul>
                </div>
              )}
              {/* The key remounts the fields after a reply, since list fields keep draft text. */}
              <ProfileFields key={chat.round} profile={profile} set={set} />
            </div>
          </div>
          <div className="save-bar">
            {current && (
              <label className="checkbox">
                <input type="checkbox" checked={mayReplace} onChange={(event) => setMayReplace(event.target.checked)} />
                Replace my current profile ({countLabel(current.profile.experience.length, "job")},{" "}
                {countLabel(current.profile.projects.length, "project")})
              </label>
            )}
            <button type="submit" className="button primary" disabled={isSaving || !mayReplace}>
              {isSaving ? "Saving…" : "Save profile"}
            </button>
            <button type="button" className="button ghost" onClick={() => window.confirm("Discard this import and start again?") && onRestart()}>Start again</button>
            <p className={status?.kind} role="status">{status?.message}</p>
          </div>
        </form>
      </ErrorsContext>
      <ImportChat imported={imported} onReply={applyReply} />
    </div>
  );
}

function SourceText({ text, profile }: { text: string; profile: Profile }) {
  const lines = useMemo(() => text.split("\n"), [text]);
  // Comparing takes longer than typing a letter, so it may lag a little behind.
  const latest = useDeferredValue(profile);
  const unplaced = useMemo(() => findUnplacedLines(lines, latest), [lines, latest]);
  return (
    <section className="source" aria-labelledby="source-heading">
      <h2 id="source-heading">Your resume</h2>
      <p role="status">
        {unplaced.size > 0
          ? `${countLabel(unplaced.size, "highlighted line")} not fully in the profile. Add what matters and ignore the rest.`
          : "Every line is in the profile."}
      </p>
      <div className="source-text" tabIndex={0} role="region" aria-label="Original text">
        {lines.map((line, index) => (
          <p key={index}>{unplaced.has(index) ? <mark>{line}</mark> : line}</p>
        ))}
      </div>
    </section>
  );
}

function ImportChat({ imported, onReply }: { imported: ImportedResume; onReply: (profile: Profile) => void }) {
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string>();
  const prompt = useMemo(() => buildImportPrompt(imported.text, imported.profile), [imported]);

  function importReply() {
    try {
      onReply(readImportReply(reply, imported.profile));
      setReply("");
      setError(undefined);
      window.scrollTo({ top: 0 });
    } catch (problem) {
      if (!(problem instanceof ReplyError)) throw problem;
      setError(problem.message);
    }
  }

  return (
    <details className="card ai-chat">
      <summary>Badly sorted? Try a free AI chat instead</summary>
      <ol>
        <li>
          <p>
            Copy the prompt into any AI chat, such as ChatGPT or Claude. It includes your resume’s text. Your name, email,
            phone, links and references are taken out, but read it first: other personal details may still be there. That
            chat’s own privacy terms apply.
          </p>
          <CopyPrompt prompt={prompt} />
        </li>
        <li>
          <label htmlFor="import-reply">Paste the whole reply</label>
          <textarea id="import-reply" rows={6} value={reply} onChange={(event) => setReply(event.target.value)} />
          <button type="button" className="button" disabled={!reply.trim()} onClick={importReply}>Use this reply</button>
          <p className="hint">This replaces everything above except your name and contact details.</p>
        </li>
      </ol>
      {error && <p className="error" role="alert">{error}</p>}
    </details>
  );
}
