import Link from "next/link";
import { getDatabase } from "../db/client.ts";
import { listApplications } from "../db/applications.ts";
import { findProfile } from "../db/profiles.ts";
import { countVersions } from "../db/versions.ts";
import { hasContent } from "../profile/schema.ts";
import { requireUserId } from "../server/currentUser.ts";
import { deleteApplicationAction, openGeneralResumeAction } from "./applications/actions.ts";
import { countLabel } from "./countLabel.ts";
import { DeleteButton } from "./DeleteButton.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { ChooseResume, Start, UnfinishedProfile } from "./GettingStarted.tsx";
import { Icon } from "./Icon.tsx";
import { MatchTape } from "./MatchTape.tsx";
import { NewAccountNote } from "./NewAccountNote.tsx";
import { ExampleNotice } from "./profile/ExampleNotice.tsx";

export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function DashboardPage({ searchParams }: Props) {
  const isNewAccount = "new-account" in (await searchParams);
  return (
    <>
      {isNewAccount && <NewAccountNote />}
      <Dashboard />
    </>
  );
}

async function Dashboard() {
  const db = await getDatabase();
  const userId = await requireUserId();
  const [profile, applications, versionCounts] = await Promise.all([
    findProfile(db, userId),
    listApplications(db, userId),
    countVersions(db, userId),
  ]);

  if (!profile) return <Start />;
  const notice = <ExampleNotice profile={profile.data} />;
  if (applications.length === 0) {
    return (
      <>
        {notice}
        {hasContent(profile.data) ? <ChooseResume /> : <UnfinishedProfile />}
      </>
    );
  }

  const general = applications.find(({ kind }) => kind === "general");
  const jobs = applications.filter(({ kind }) => kind === "job");
  return (
    <>
      {notice}
      <div className="page-heading">
        <div>
          <h1>Applications</h1>
          {jobs.length > 0 && <p className="subtitle">{countLabel(jobs.length, "application")}, newest first</p>}
        </div>
        <Link href="/applications/new" className="button primary"><Icon name="plus" />New application</Link>
      </div>
      {general ? (
        <GeneralRow resume={general} versionCount={versionCounts.get(general.id) ?? 0} />
      ) : (
        <form action={openGeneralResumeAction} className="general-offer">
          <span className="hint">Need a resume that isn’t for one job?</span>{" "}
          <button className="link">Make a general resume</button>
        </form>
      )}
      {jobs.length === 0 ? (
        <EmptyState icon="document" title="No applications yet">
          Found a job you like? Paste its description to see how you compare, then tailor your resume to it.
        </EmptyState>
      ) : (
        <ul className="card application-list">
          {jobs.map((application) => (
            <ApplicationRow
              key={application.id}
              application={application}
              versionCount={versionCounts.get(application.id) ?? 0}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function GeneralRow({ resume, versionCount }: { resume: ListedApplication; versionCount: number }) {
  const { id, jobTitle, updatedAt } = resume;
  const savedVersions = versionCount > 0 && countLabel(versionCount, "saved version");
  return (
    <div className="card application-list general-resume">
      <div className="application-row">
        <div className="application-name">
          <h2><Link href={`/applications/${id}/edit`}>{jobTitle}</Link></h2>
          <p className="hint">Changed {dateFormat.format(updatedAt)}</p>
        </div>
        <p className="application-match hint">Not tied to a job</p>
        <div className="application-state">
          <VersionBadge savedVersions={savedVersions} />
        </div>
        <DeleteButton
          label={`Delete ${jobTitle}`}
          question={`Delete your general resume${savedVersions ? ` and its ${savedVersions}` : ""} for good? Your profile stays.`}
          action={deleteApplicationAction.bind(null, id)}
        />
      </div>
    </div>
  );
}

function VersionBadge({ savedVersions }: { savedVersions: string | false }) {
  return savedVersions ? (
    <span className="badge matched"><Icon name="check" />{savedVersions}</span>
  ) : (
    <span className="badge">Ready to download</span>
  );
}

type ListedApplication = Awaited<ReturnType<typeof listApplications>>[number];

interface RowProps {
  application: ListedApplication;
  versionCount: number;
}

function ApplicationRow({ application, versionCount }: RowProps) {
  const { id, jobTitle, company, createdAt, analysis, tailoring } = application;
  const { matches } = analysis;
  const matchedCount = matches.filter(({ status }) => status === "matched").length;
  const openCount = matches.filter((match) => match.status !== "matched" && !tailoring.answers?.[match.id]).length;
  const savedVersions = versionCount > 0 && countLabel(versionCount, "saved version");

  return (
    <li className="application-row">
      <div className="application-name">
        <h2><Link href={`/applications/${id}`}>{jobTitle}</Link></h2>
        <p className="hint">{[company, dateFormat.format(createdAt)].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="application-match">
        {matches.length > 0 ? (
          <>
            <MatchTape matches={matches} />
            <span className="hint">{matchedCount} of {matches.length} skills matched</span>
          </>
        ) : (
          <span className="hint">No skills found in this job yet</span>
        )}
      </div>
      <div className="application-state">
        {(savedVersions || openCount === 0) && <VersionBadge savedVersions={savedVersions} />}
        {openCount > 0 && <span className="badge">{countLabel(openCount, "skill")} to check</span>}
      </div>
      <DeleteButton
        label={`Delete ${jobTitle}`}
        question={`Delete this application${savedVersions ? ` and its ${savedVersions}` : ""} for good?`}
        action={deleteApplicationAction.bind(null, id)}
      />
    </li>
  );
}
