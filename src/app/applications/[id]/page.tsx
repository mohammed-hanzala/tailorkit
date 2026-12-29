import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AI_CHAT_NAME } from "../../../assistant/reply.ts";
import { buildPrompt } from "../../../assistant/prompt.ts";
import type { Match, MatchStatus } from "../../../matching/types.ts";
import { hasSkill } from "../../../profile/addSkill.ts";
import { loadTailoredApplication } from "../../../server/tailoredApplication.ts";
import { suggestCategory } from "../../../tailoring/buildResume.ts";
import { Icon } from "../../Icon.tsx";
import { StatusBadge } from "../../StatusBadge.tsx";
import { AiChatHelper } from "./AiChatHelper.tsx";
import { AddRequirement } from "./AddRequirement.tsx";
import { MatchSummary } from "./MatchSummary.tsx";
import { RematchButton } from "./RematchButton.tsx";
import { SkillReview, type SkillOption } from "./SkillReview.tsx";

export const metadata: Metadata = { title: "Skills" };
export const dynamic = "force-dynamic";

/** The ones that need an answer. */
const QUESTIONS: { status: MatchStatus; description: string }[] = [
  { status: "likely", description: "Something in your profile points to these. Do you have them?" },
  { status: "missing", description: "Nothing in your profile shows these. Do you have them?" },
];

export default async function SkillsPage({ params }: { params: Promise<{ id: string }> }) {
  const loaded = await loadTailoredApplication((await params).id);
  if (!loaded) notFound();
  const { application, profile, profileVersion } = loaded;
  const { id, kind, analysis, tailoring, jobDescription } = application;
  if (kind === "general") redirect(`/applications/${id}/edit`);

  const categories = profile.skills.map(({ category }) => category);
  const isInProfile = ({ anyOf }: Match) => anyOf.some((name) => hasSkill(profile, name));

  // A skill that's already listed only needs confirming, not adding.
  const toOptions = (match: Match): SkillOption[] =>
    isInProfile(match)
      ? []
      : match.anyOf.map((skill) => ({ skill, category: suggestCategory(skill, profile.skills) }));

  const toReviews = (matches: Match[]) =>
    matches.map((match) => (
      <SkillReview
        key={match.id}
        applicationId={id}
        match={match}
        answer={tailoring.answers[match.id] ?? null}
        options={toOptions(match)}
        categories={categories}
      />
    ));

  const matched = analysis.matches.filter(({ status }) => status === "matched");
  const questions = analysis.matches.filter(({ status }) => status !== "matched");
  const answeredCount = questions.filter((match) => tailoring.answers[match.id]).length;

  return (
    <>
      {profileVersion !== application.profileVersion && <RematchButton id={id} />}
      <div className="with-aside">
        <div>
          <p className="intro">
            Only skills you say you have are added to this resume. To use one in future applications, save it to your
            profile too.
          </p>

          {QUESTIONS.map(({ status, description }) => {
            const matches = questions.filter((match) => match.status === status);
            if (matches.length === 0) return null;
            return (
              <section key={status} className="card matches" aria-labelledby={`${status}-heading`}>
                <header>
                  <h2 id={`${status}-heading`}><StatusBadge status={status} count={matches.length} /></h2>
                  <p className="hint">{description}</p>
                </header>
                <ul>{toReviews(matches)}</ul>
              </section>
            );
          })}

          {matched.length > 0 && (
            <details className="card matches" open={questions.length === 0}>
              <summary>
                <StatusBadge status="matched" count={matched.length} />{" "}
                <span className="hint">{matched.map(({ label }) => label).join(", ")}</span>
              </summary>
              <ul>{toReviews(matched)}</ul>
            </details>
          )}

          <AddRequirement id={id} />
          <AiChatHelper
            id={id}
            prompt={buildPrompt(jobDescription, profile)}
            isImported={analysis.provider === AI_CHAT_NAME}
          />
        </div>

        <aside className="aside" aria-label="About this job">
          <MatchSummary matches={analysis.matches} />
          <details className="card">
            <summary>Full job description</summary>
            <p className="job-description">{jobDescription}</p>
          </details>
        </aside>
      </div>

      <div className="save-bar">
        <Link href={`/applications/${id}/edit`} className="button primary">Next: edit your resume<Icon name="arrow" /></Link>
        {questions.length > 0 && <p className="hint">{answeredCount} of {questions.length} answered</p>}
      </div>
    </>
  );
}
