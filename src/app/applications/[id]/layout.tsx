import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getDatabase } from "../../../db/client.ts";
import { countVersions } from "../../../db/versions.ts";
import { requireUserId } from "../../../server/currentUser.ts";
import { loadTailoredApplication } from "../../../server/tailoredApplication.ts";
import { needsConfirming } from "../../../tailoring/review.ts";
import { Icon } from "../../Icon.tsx";
import { ExampleNotice } from "../../profile/ExampleNotice.tsx";
import { StepNav } from "./StepNav.tsx";

interface Props {
  children: ReactNode;
  params: Promise<{ id: string }>;
}

export default async function ApplicationLayout({ children, params }: Props) {
  const loaded = await loadTailoredApplication((await params).id);
  if (!loaded) notFound();
  const { application, profile, lines } = loaded;
  const isGeneral = application.kind === "general";
  const { id, jobTitle, company, analysis, tailoring } = application;
  const questions = analysis.matches.filter(({ status }) => status !== "matched");
  const versionCounts = await countVersions(await getDatabase(), await requireUserId());
  return (
    <>
      <Link href="/" className="back-link"><Icon name="back" />Applications</Link>
      <ExampleNotice profile={profile} />
      <div className="application-heading">
        <div>
          <h1>{jobTitle}</h1>
          {(company || isGeneral) && <p className="subtitle">{company ?? "Not tied to a job"}</p>}
        </div>
        <StepNav
          id={id}
          hasSkillsStep={!isGeneral}
          questionCount={questions.length}
          answeredCount={questions.filter((match) => tailoring.answers[match.id]).length}
          unconfirmedCount={lines.filter(needsConfirming).length}
          versionCount={versionCounts.get(id) ?? 0}
        />
      </div>
      {children}
    </>
  );
}
