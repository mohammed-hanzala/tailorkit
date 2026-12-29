import type { ReactNode } from "react";
import type { MatchStatus } from "../../matching/types.ts";
import { StatusBadge } from "../StatusBadge.tsx";

const EXAMPLE: { skill: string; status: MatchStatus; text: string }[] = [
  { skill: "PostgreSQL", status: "matched", text: "In your skills, so it moves to the front." },
  { skill: "REST APIs", status: "likely", text: "Your internship points to it. You decide." },
  { skill: "Kubernetes", status: "missing", text: "Left off, unless you say you have it." },
];

/** A login or sign-up form, beside what TailorKit does. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-form">{children}</div>
      <section className="pitch" aria-labelledby="pitch-heading">
        <h2 id="pitch-heading">A resume for every job.{" "}<br />Nothing made up.</h2>
        <p>Paste a job description. TailorKit compares it with your real experience and fits your resume to one page.</p>
        <figure>
          <figcaption>Example: what a job asks for</figcaption>
          <ul>
            {EXAMPLE.map(({ skill, status, text }) => (
              <li key={skill}>
                <strong>{skill}</strong>
                <StatusBadge status={status} />
                <span className="hint">{text}</span>
              </li>
            ))}
          </ul>
        </figure>
      </section>
    </div>
  );
}
