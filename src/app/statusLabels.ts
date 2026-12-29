import type { MatchStatus } from "../matching/types.ts";

export const STATUS_LABELS: Record<MatchStatus, string> = {
  matched: "Matched",
  likely: "Likely match",
  missing: "Missing",
};
