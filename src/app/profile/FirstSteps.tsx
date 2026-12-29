import type { Profile } from "../../profile/schema.ts";
import { Icon } from "../Icon.tsx";

/** Suggests where to begin in an empty profile, ticking off each part as it's filled in. */
export function FirstSteps({ profile }: { profile: Profile }) {
  const { name, education, experience, projects, skills } = profile;
  const steps = [
    { id: "about", label: "Your name and contact details", isDone: name.trim() !== "" },
    {
      id: education.length > 0 && experience.length === 0 ? "education" : "experience",
      label: "Experience, education or projects",
      isDone: experience.length + education.length + projects.length > 0,
    },
    { id: "skills", label: "Your skills", isDone: skills.length > 0 },
  ];
  return (
    <section className="card first-steps" aria-labelledby="first-steps-heading">
      <h2 id="first-steps-heading">Start here</h2>
      <p className="hint">Your name and one other section are enough to continue. You can add the rest whenever you like.</p>
      <ol>
        {steps.map(({ id, label, isDone }, index) => (
          <li key={label}>
            <a href={`#${id}`}>
              <span className={isDone ? "step-marker done" : "step-marker"}>{isDone ? <Icon name="check" /> : index + 1}</span>
              {label}
              {isDone && <span className="visually-hidden"> (done)</span>}
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
