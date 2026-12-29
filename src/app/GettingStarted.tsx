import Link from "next/link";
import { openGeneralResumeAction } from "./applications/actions.ts";
import { ChoiceCard } from "./ChoiceCard.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { addExampleProfileAction } from "./profile/exampleActions.ts";

/** For someone without a profile. */
export function Start() {
  return (
    <>
      <h1>How do you want to start?</h1>
      <p className="subtitle">
        Everything begins with a profile of your real skills and experience. You only make it once, and you can change it
        whenever you like.
      </p>
      <ul className="choices-grid">
        <ChoiceCard icon="import" title="Import my resume" to="/profile/import">
          Upload a PDF or Word file, or paste the text. You check everything before it’s saved.
        </ChoiceCard>
        <ChoiceCard icon="pencil" title="Start from scratch" to="/profile">
          No resume yet? Fill in a short form. Your name and one section are enough to begin.
        </ChoiceCard>
        <ChoiceCard icon="profile" title="Look around with an example" to={addExampleProfileAction}>
          Try everything with a made-up person’s profile. You can clear it with one button.
        </ChoiceCard>
      </ul>
    </>
  );
}

/** For someone with a profile and no resumes yet. */
export function ChooseResume() {
  return (
    <>
      <h1>What do you need?</h1>
      <p className="subtitle">Your profile is ready. You can always make the other one later.</p>
      <ul className="choices-grid">
        <ChoiceCard icon="document" title="A general resume" to={openGeneralResumeAction}>
          No job description needed. Choose what to show, pick a template and download it.
        </ChoiceCard>
        <ChoiceCard icon="dashboard" title="A resume for a specific job" to="/applications/new">
          Paste the job description, see how you compare, and tailor your resume to it.
        </ChoiceCard>
      </ul>
    </>
  );
}

/** For someone who has only saved their name. */
export function UnfinishedProfile() {
  return (
    <EmptyState
      icon="profile"
      title="Your profile needs one more section"
      actions={<Link href="/profile" className="button primary">Continue your profile</Link>}
    >
      It only has your name and contact details so far. Add some experience, education, projects or skills to make a resume.
    </EmptyState>
  );
}
