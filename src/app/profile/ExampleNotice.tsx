import Link from "next/link";
import { listApplications } from "../../db/applications.ts";
import { getDatabase } from "../../db/client.ts";
import { findExampleFacts } from "../../profile/example.ts";
import type { Profile } from "../../profile/schema.ts";
import { requireUserId } from "../../server/currentUser.ts";
import { loadExampleProfile } from "../../server/exampleProfile.ts";
import { countLabel } from "../countLabel.ts";
import { DeleteButton } from "../DeleteButton.tsx";
import { clearExampleAction } from "./exampleActions.ts";

const FACTS_SHOWN = 2;

/** Warns while made-up facts from the example are still in the profile. */
export async function ExampleNotice({ profile }: { profile: Profile }) {
  const example = await loadExampleProfile();
  const facts = findExampleFacts(profile, example);
  if (facts.length === 0) return null;

  // Once it has the user's own name, their work is in it too, so it's no longer offered for deletion.
  if (profile.name !== example.name) {
    const others = facts.length - FACTS_SHOWN;
    return (
      <p className="notice">
        <strong>Your profile still has made-up facts from the example:</strong>{" "}
        {facts.slice(0, FACTS_SHOWN).map((fact) => `“${fact}”`).join(", ")}
        {others > 0 && ` and ${others} more`}. Replace or remove them in your <Link href="/profile">profile</Link> before
        sending a resume.
      </p>
    );
  }

  const resumes = (await listApplications(await getDatabase(), await requireUserId())).length;
  const madeWithIt = resumes > 0 ? ` and the ${countLabel(resumes, "resume")} made with it` : "";
  return (
    <div className="notice example-notice">
      <p><strong>This is a made-up example.</strong> Look around, then clear it to start your own.</p>
      <DeleteButton
        label="Clear the example"
        text="Clear the example"
        question={`Delete this profile${madeWithIt}, including any changes?`}
        action={clearExampleAction}
      />
    </div>
  );
}
