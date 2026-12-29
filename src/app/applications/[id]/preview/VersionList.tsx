"use client";

import { DeleteButton } from "../../../DeleteButton.tsx";
import { deleteVersionAction } from "../actions.ts";

interface Version {
  id: string;
  savedAt: string;
  isCurrent: boolean;
}

interface Props {
  applicationId: string;
  versions: Version[];
}

export function VersionList({ applicationId, versions }: Props) {
  return (
    <section className="card versions" aria-labelledby="versions-heading">
      <h2 id="versions-heading">Saved versions</h2>
      <p className="hint">
        Each download is saved here and never changes, even if you edit your profile or this resume.
      </p>
      {versions.length === 0 ? (
        <p className="hint">No saved versions yet.</p>
      ) : (
        <ul>
          {versions.map((version) => (
            <VersionItem key={version.id} applicationId={applicationId} version={version} />
          ))}
        </ul>
      )}
      {versions[0] && !versions[0].isCurrent && (
        <p className="hint">Your resume has changed since the latest version. Download it to save a new one.</p>
      )}
    </section>
  );
}

function VersionItem({ applicationId, version }: { applicationId: string; version: Version }) {
  const { id, savedAt, isCurrent } = version;
  const url = `/applications/${applicationId}/versions/${id}`;

  return (
    <li>
      <span>
        <strong>{savedAt}</strong> {isCurrent && <span className="hint">Same as your current resume</span>}
      </span>
      <span className="version-actions">
        <a href={url} target="_blank" rel="noreferrer" aria-label={`View version from ${savedAt}`}>View</a>
        <a href={`${url}?download`} aria-label={`Download version from ${savedAt}`}>Download</a>
        <DeleteButton
          label={`Delete version from ${savedAt}`}
          question="Delete this version for good?"
          action={() => deleteVersionAction(applicationId, id)}
        />
      </span>
    </li>
  );
}
