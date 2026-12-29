"use client";

import { useActionState, useState } from "react";
import { createApplicationAction } from "../actions.ts";

export function ApplicationForm() {
  const [state, submit, isPending] = useActionState(createApplicationAction, {});
  // Controlled, because React clears form fields after an action, even one that failed.
  const [values, setValues] = useState({ jobDescription: "", jobTitle: "", company: "" });
  const field = (name: keyof typeof values) => ({
    id: name,
    name,
    value: values[name],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
  });

  return (
    <form action={submit} className="card tall-text new-application">
      <div className="field">
        <label htmlFor="jobDescription">Job description</label>
        <textarea
          {...field("jobDescription")}
          rows={18}
          required
          aria-describedby={state.error && "form-error"}
        />
      </div>
      <div>
        <div className="field">
          <label htmlFor="jobTitle">Job title <span className="hint">(optional)</span></label>
          <input {...field("jobTitle")} maxLength={200} />
        </div>
        <div className="field">
          <label htmlFor="company">Company <span className="hint">(optional)</span></label>
          <input {...field("company")} maxLength={200} />
        </div>
        <button className="button primary" disabled={isPending}>
          {isPending ? "Comparing with your profile…" : "Compare with my profile"}
        </button>
        {state.error && <p id="form-error" className="error" role="alert">{state.error}</p>}
      </div>
    </form>
  );
}
