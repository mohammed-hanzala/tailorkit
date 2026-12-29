import { MATCH_STATUSES, type Match } from "../../../matching/types.ts";
import { MatchTape } from "../../MatchTape.tsx";
import { StatusBadge } from "../../StatusBadge.tsx";

/** How the profile compares with the job, at a glance. */
export function MatchSummary({ matches }: { matches: Match[] }) {
  const count = (status: Match["status"]) => matches.filter((match) => match.status === status).length;
  return (
    <section className="card match-summary" aria-labelledby="summary-heading">
      <h2 id="summary-heading">Your match</h2>
      {matches.length === 0 ? (
        <p className="hint">No skills found in this job yet. Add the ones it asks for.</p>
      ) : (
        <>
          <p className="match-count"><strong>{count("matched")}</strong> of {matches.length} skills matched</p>
          <MatchTape matches={matches} />
          <div className="badges">
            {MATCH_STATUSES.filter((status) => count(status) > 0).map((status) => (
              <StatusBadge key={status} status={status} count={count(status)} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
