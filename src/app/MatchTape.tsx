import { MATCH_STATUSES, type Match } from "../matching/types.ts";

/** One mark per skill the job asks for. It's decorative, so always show the numbers next to it. */
export function MatchTape({ matches }: { matches: Match[] }) {
  const marks = MATCH_STATUSES.flatMap((status) => matches.filter((match) => match.status === status));
  return (
    <span className="match-tape" aria-hidden="true">
      {marks.map(({ id, status }) => <span key={id} className={status} />)}
    </span>
  );
}
