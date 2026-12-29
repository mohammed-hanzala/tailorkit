"use client";

import { ActionMessage } from "../../../ActionMessage.tsx";
import { saveVersionAction } from "../actions.ts";
import { Icon } from "../../../Icon.tsx";
import { useAction } from "../../../useAction.ts";

/** Saves a version, then downloads exactly what was saved. */
export function DownloadButton({ applicationId }: { applicationId: string }) {
  const { run, isPending, result } = useAction();

  const download = () =>
    run(
      () => saveVersionAction(applicationId),
      ({ versionId }) => window.location.assign(`/applications/${applicationId}/versions/${versionId}?download`),
    );

  return (
    <div className="export">
      <button type="button" className="button primary" disabled={isPending} onClick={download}>
        {!isPending && <Icon name="import" />}
        {isPending ? "Creating PDF…" : "Download PDF"}
      </button>
      <ActionMessage {...result} />
    </div>
  );
}
