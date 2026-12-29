"use client";

import { useState } from "react";
import { ActionMessage } from "../../ActionMessage.tsx";
import { addRequirement } from "./actions.ts";
import { useAction } from "../../useAction.ts";

export function AddRequirement({ id }: { id: string }) {
  const { run, isPending, result } = useAction();
  const [name, setName] = useState("");
  return (
    <form
      className="card add-requirement"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => addRequirement(id, name), () => setName(""));
      }}
    >
      <label htmlFor="new-requirement">Did we miss something?</label>
      <p className="hint">Simple rules find these, so they can miss some. Type it as it appears in the job description.</p>
      <div className="inline-form">
        <input id="new-requirement" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
        <button className="button" disabled={isPending || !name.trim()}>Add</button>
      </div>
      <ActionMessage {...result} />
    </form>
  );
}
