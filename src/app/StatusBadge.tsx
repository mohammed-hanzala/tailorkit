import type { MatchStatus } from "../matching/types.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { STATUS_LABELS } from "./statusLabels.ts";

const STATUS_ICONS: Record<MatchStatus, IconName> = {
  matched: "check",
  likely: "question",
  missing: "minus",
};

/** A match state, shown with color, an icon and words so that none is needed alone. */
export function StatusBadge({ status, count }: { status: MatchStatus; count?: number }) {
  return (
    <span className={`badge ${status}`}>
      <Icon name={STATUS_ICONS[status]} />
      {count} {STATUS_LABELS[status]}
    </span>
  );
}
