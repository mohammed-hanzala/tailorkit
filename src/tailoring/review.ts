import type { Match } from "../matching/types.ts";
import type { Profile } from "../profile/schema.ts";
import { checkEdit, type Concern } from "./factCheck.ts";
import { listLines, type Line } from "./lines.ts";
import { rankLines } from "./relevance.ts";
import type { Tailoring } from "./types.ts";
import { suggestWording } from "./wording.ts";

export interface Suggestion {
  text: string;
  source: "rules" | "ai";
  concerns: Concern[];
}

/** A line with everything needed to review it. */
export interface ReviewLine extends Line {
  isHidden: boolean;
  /** The text that will be on the resume. */
  current: string;
  isEdited: boolean;
  isConfirmed: boolean;
  concerns: Concern[];
  reasons: string[];
  score: number;
  suggestion: Suggestion | null;
}

export function reviewLines(
  profile: Profile,
  tailoring: Tailoring,
  matches: Match[],
  jobDescription: string,
): ReviewLine[] {
  const lines = listLines(profile);
  const relevance = rankLines(lines, matches, jobDescription);

  return lines.map((line) => {
    const saved = tailoring.edits[line.id];
    // An edit of text that has since changed in the profile is out of date.
    const edit = saved?.original === line.text ? saved : undefined;
    const current = edit?.text ?? line.text;

    const fromAi = tailoring.suggestions[line.id];
    const candidates: Omit<Suggestion, "concerns">[] = [];
    if (fromAi) candidates.push({ text: fromAi, source: "ai" });
    const reworded = suggestWording(current, matches);
    if (reworded) candidates.push({ text: reworded, source: "rules" });
    const suggestion = candidates.find(({ text }) => text !== current && !tailoring.dismissed.includes(text));

    return {
      ...line,
      ...relevance.get(line.id)!,
      isHidden: tailoring.hidden.includes(line.id),
      current,
      isEdited: edit !== undefined,
      isConfirmed: edit?.isConfirmed ?? false,
      concerns: edit ? checkEdit(line, edit.text) : [],
      suggestion: suggestion ? { ...suggestion, concerns: checkEdit(line, suggestion.text) } : null,
    };
  });
}

/** Whether a line makes new claims that the user hasn't confirmed yet. */
export const needsConfirming = ({ isHidden, isConfirmed, concerns }: ReviewLine) =>
  !isHidden && !isConfirmed && concerns.some(({ level }) => level === "confirm");
