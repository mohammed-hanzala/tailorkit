"use client";

import Link from "next/link";
import { needsConfirming, type ReviewLine } from "../../../../tailoring/review.ts";
import { ActionMessage } from "../../../ActionMessage.tsx";
import { fitOnePage, showAllLines } from "../actions.ts";
import { PdfFrame } from "../PdfFrame.tsx";
import { FitStatus, useFit } from "../FitStatus.tsx";
import { useAction } from "../../../useAction.ts";
import { Icon } from "../../../Icon.tsx";
import { EmptyState } from "../../../EmptyState.tsx";
import { LineEditor } from "./LineEditor.tsx";

interface Props {
  id: string;
  lines: ReviewLine[];
  /** Changes whenever the resume might have. */
  revision: string;
}

export function ResumeEditor({ id, lines, revision }: Props) {
  const fit = useFit(id, revision);
  const { run, isPending, result } = useAction();
  const hiddenCount = lines.filter(({ isHidden }) => isHidden).length;
  const unconfirmedCount = lines.filter(needsConfirming).length;
  const endings = new Map(typeof fit === "object" ? fit.shortEndings.map(({ id, ending }) => [id, ending]) : []);
  const isTooLong = typeof fit === "object" && !fit.fits;

  return (
    <>
      <div className="with-aside edit-layout">
        <div>
          {groupLines(lines).map(({ section, entries }) => (
            <section key={section} className="card edit-section">
              <h2>{section}</h2>
              {entries.map(({ entry, lines }) => (
                <div key={entry ?? section}>
                  {entry && <h3>{entry}</h3>}
                  <ul>
                    {lines.map((line) => (
                      <LineEditor key={line.id} applicationId={id} line={line} shortEnding={endings.get(line.id)} />
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ))}
          {lines.length === 0 && (
            <EmptyState
              icon="profile"
              title="Nothing to edit yet"
              actions={<Link href="/profile" className="button">Open your profile</Link>}
            >
              Your profile has no summary or bullet points. Add some, then choose the best ones here.
            </EmptyState>
          )}
        </div>
        <aside className="aside page-aside" aria-label="Preview">
          {unconfirmedCount > 0 ? (
            <p className="page-placeholder">Confirm the marked lines to see the page again.</p>
          ) : (
            <PdfFrame id={id} revision={revision} />
          )}
        </aside>
      </div>

      <div className="save-bar">
        <Link href={`/applications/${id}/preview`} className="button primary">Next: preview<Icon name="arrow" /></Link>
        {isTooLong && (
          <button type="button" className="button" disabled={isPending} onClick={() => run(() => fitOnePage(id))}>
            {isPending ? "Fitting…" : "Fit to one page"}
          </button>
        )}
        {hiddenCount > 0 && (
          <button type="button" className="button" disabled={isPending} onClick={() => run(() => showAllLines(id))}>
            Show all ({hiddenCount} hidden)
          </button>
        )}
        <FitStatus fit={fit} />
        {unconfirmedCount > 0 && (
          <p className="error">{unconfirmedCount} {unconfirmedCount === 1 ? "line needs" : "lines need"} confirming</p>
        )}
        <ActionMessage {...result} />
      </div>
    </>
  );
}

/** Groups neighboring lines by section, then by the job or project they belong to. */
function groupLines(lines: ReviewLine[]) {
  const sections: { section: string; entries: { entry: string | null; lines: ReviewLine[] }[] }[] = [];
  for (const line of lines) {
    if (sections.at(-1)?.section !== line.section) sections.push({ section: line.section, entries: [] });
    const { entries } = sections.at(-1)!;
    if (entries.length === 0 || entries.at(-1)!.entry !== line.entry) entries.push({ entry: line.entry, lines: [] });
    entries.at(-1)!.lines.push(line);
  }
  return sections;
}
