import type { Match } from "../matching/types.ts";
import { mentionsSkill } from "../matching/skillNames.ts";
import { meaningfulStems } from "../offline/words.ts";
import type { Line } from "./lines.ts";

export interface Relevance {
  score: number;
  /** The requirements this line speaks to, for showing why it ranks where it does. */
  reasons: string[];
}

const REQUIRED_POINTS = 3;
const PREFERRED_POINTS = 1.5;
/** Using a skill in the project counts for less than the line itself showing it. */
const CONTEXT_SHARE = 0.4;
const SHARED_WORD_POINTS = 0.25;
const MAX_SHARED_WORD_POINTS = 2;
const RESULT_POINTS = 0.5;

/**
 * Scores how well each line supports this job, so the least useful ones can be hidden first.
 * Without a job, every line scores the same and the user's own order stands.
 */
export function rankLines(lines: Line[], matches: Match[], jobDescription: string): Map<string, Relevance> {
  if (!jobDescription) return new Map(lines.map(({ id }) => [id, { score: 0, reasons: [] }]));
  const jobWords = meaningfulStems(jobDescription);
  return new Map(
    lines.map((line) => {
      let score = 0;
      const reasons: string[] = [];
      for (const { label, anyOf, importance } of matches) {
        const points = importance === "required" ? REQUIRED_POINTS : PREFERRED_POINTS;
        const isIn = (text: string) => anyOf.some((skill) => mentionsSkill(text, skill));
        if (isIn(line.text)) score += points;
        else if (isIn(line.context)) score += points * CONTEXT_SHARE;
        else continue;
        reasons.push(label);
      }
      const sharedWords = [...meaningfulStems(line.text)].filter((word) => jobWords.has(word)).length;
      score += Math.min(sharedWords * SHARED_WORD_POINTS, MAX_SHARED_WORD_POINTS);
      if (/\d/.test(line.text)) score += RESULT_POINTS;
      return [line.id, { score, reasons }];
    }),
  );
}
