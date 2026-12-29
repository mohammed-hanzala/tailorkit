import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDatabase } from "../../../../db/client.ts";
import { listVersions } from "../../../../db/versions.ts";
import { requireUserId } from "../../../../server/currentUser.ts";
import { loadTailoredApplication, toVersionContent } from "../../../../server/tailoredApplication.ts";
import { needsConfirming } from "../../../../tailoring/review.ts";
import { Icon } from "../../../Icon.tsx";
import { PdfFrame } from "../PdfFrame.tsx";
import { DownloadButton } from "./DownloadButton.tsx";
import { isTemplateId, DEFAULT_TEMPLATE_ID } from "../../../../templates/catalog.ts";
import { PreviewFit } from "./PreviewFit.tsx";
import { TemplatePicker } from "./TemplatePicker.tsx";
import { VersionList } from "./VersionList.tsx";

export const metadata: Metadata = { title: "Preview" };
export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const loaded = await loadTailoredApplication((await params).id);
  if (!loaded) notFound();
  const { application, lines } = loaded;
  const { id, kind, analysis, tailoring, templateId } = application;
  const isGeneral = kind === "general";
  const revision = application.updatedAt.toISOString();
  const editLink = <Link href={`/applications/${id}/edit`}>Go to the Edit step</Link>;

  const versions = await listVersions(await getDatabase(), await requireUserId(), id, toVersionContent(loaded));
  const versionList = (
    <VersionList
      applicationId={id}
      versions={versions.map((version) => ({ ...version, savedAt: dateFormat.format(version.createdAt) }))}
    />
  );

  if (lines.some(needsConfirming)) {
    return (
      <>
        <p className="notice">Some of your edits make new claims. Confirm that they’re true, or change them. {editLink}</p>
        {versionList}
      </>
    );
  }

  const added = analysis.matches.flatMap(({ id }) => tailoring.answers[id]?.listed?.skill ?? []);
  const edited = lines.filter(({ isEdited, isHidden }) => isEdited && !isHidden);
  const hidden = lines.filter(({ isHidden }) => isHidden);

  return (
    <>
      <div className="preview-layout">
        <div className="preview-controls">
          <div className="card preview-download">
            <PreviewFit id={id} revision={revision} />
            <DownloadButton applicationId={id} />
          </div>
          <TemplatePicker applicationId={id} current={isTemplateId(templateId) ? templateId : DEFAULT_TEMPLATE_ID} />
        </div>
        <PdfFrame id={id} revision={revision} />
        <div className="preview-details">
          {versionList}
          <section className="card">
            <h2>Changes from your profile</h2>
            <ul className="changes">
              {!isGeneral && <li>{added.length > 0 ? `Skills added: ${added.join(", ")}` : "No skills added"}</li>}
              <li>{edited.length} reworded, {hidden.length} hidden</li>
              {!isGeneral && (
                <li>Skills this job asks for come first in their group, and the most relevant projects come first</li>
              )}
            </ul>
          </section>
          {isGeneral && (
            <section className="card tailor-next">
              <h2>Found a job you like?</h2>
              <p className="hint">Make a version for it from the same profile. This one stays as it is.</p>
              <Link href="/applications/new" className="button">Tailor to a job<Icon name="arrow" /></Link>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
