"use client";

import { useState, type ReactNode } from "react";
import type { ImportedResume } from "../../../import/readResume.ts";
import { MAX_FILE_BYTES } from "../../../import/types.ts";
import type { Profile } from "../../../profile/schema.ts";
import { ImportReview } from "./ImportReview.tsx";

export interface CurrentProfile {
  profile: Profile;
  version: number;
}

/** Two steps: choose a resume, then check how it was sorted. */
export function ResumeImport({ current }: { current: CurrentProfile | undefined }) {
  const [imported, setImported] = useState<ImportedResume>();
  if (imported) return <ImportReview imported={imported} current={current} onRestart={() => setImported(undefined)} />;
  return (
    <ChooseResume onImported={setImported}>
      {current && <p className="subtitle">You’ll see everything before it replaces your current profile.</p>}
    </ChooseResume>
  );
}

function ChooseResume({ onImported, children }: { onImported: (resume: ImportedResume) => void; children: ReactNode }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [isReading, setIsReading] = useState(false);

  async function send(name: "file" | "text", value: File | string) {
    if (value instanceof File && value.size > MAX_FILE_BYTES) {
      setError("This file is larger than 5 MB. Try pasting the text.");
      return;
    }
    const form = new FormData();
    form.set(name, value);
    setIsReading(true);
    setError(undefined);
    try {
      const response = await fetch("/api/import", { method: "POST", body: form });
      const body = await response.json();
      if (response.ok) onImported(body);
      else setError(body.message);
    } catch {
      setError("The resume couldn’t be read. Check that the app is still running, then try again.");
    } finally {
      setIsReading(false);
    }
  }

  return (
    <>
      <h1>Import a resume</h1>
      <p className="subtitle">TailorKit sorts it into sections, and you check the result before anything is saved. Your file isn’t kept.</p>
      {children}
      <div className="import-choices">
        <div className="card">
          <label htmlFor="file">Upload a file</label>
          <p id="file-hint" className="hint">PDF or Word document (.docx), up to 5 MB. Choose it or drop it here.</p>
          <input
            id="file"
            type="file"
            accept=".pdf,.docx"
            aria-describedby="file-hint"
            disabled={isReading}
            onChange={({ target }) => {
              const file = target.files?.[0];
              // Cleared so that choosing the same file again also works.
              target.value = "";
              if (file) void send("file", file);
            }}
          />
        </div>
        <form
          className="card"
          onSubmit={(event) => {
            event.preventDefault();
            void send("text", text);
          }}
        >
          <div className="field tall-text">
            <label htmlFor="text">Or paste its text</label>
            <textarea id="text" rows={12} value={text} onChange={(event) => setText(event.target.value)} />
          </div>
          <button className="button" disabled={isReading || !text.trim()}>Sort this text</button>
        </form>
      </div>
      <p role="status">{isReading && "Reading your resume…"}</p>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
