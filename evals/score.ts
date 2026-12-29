import { isSameSkill } from "../src/matching/skillNames.ts";
import type { Match, MatchStatus } from "../src/matching/types.ts";
import type { Label } from "./cases.ts";

export interface CaseScore {
  /** Expected requirements paired with what was found for them. */
  pairs: { label: Label & { status: MatchStatus }; match: Match }[];
  /** Expected requirements that weren't found. */
  missed: Label[];
  /** Things reported that the job doesn't ask for, or a repeat that contradicts another result. */
  extra: Match[];
}

const simplify = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function hasSameName(label: Label, match: Match): boolean {
  return [match.label, ...match.anyOf].some((found) =>
    label.names.some((name) => isSameSkill(name, found) || simplify(name) === simplify(found)),
  );
}

function hasSameQuote(label: Label, match: Match): boolean {
  const [a, b] = [simplify(label.quote), simplify(match.quote)].map((text) => ` ${text} `);
  return a!.includes(b!) || b!.includes(a!);
}

/**
 * Pairs results with labels: first by name, then by quote for wording the label didn't foresee.
 * Names go first because one quote can hold several skills, as in "Docker and Kubernetes".
 */
export function scoreCase(labels: Label[], matches: Match[]): CaseScore {
  const pairs = new Map<Label, Match>();
  let remaining = [...matches];

  const pairUp = (isPair: (label: Label, match: Match) => boolean) => {
    for (const label of labels) {
      if (pairs.has(label)) continue;
      const match = remaining.find((candidate) => isPair(label, candidate));
      if (!match) continue;
      pairs.set(label, match);
      remaining = remaining.filter((other) => other !== match);
    }
  };
  pairUp((label, match) => hasSameName(label, match) && hasSameQuote(label, match));
  pairUp(hasSameName);
  pairUp(hasSameQuote);

  // Listing a requirement twice is harmless, unless the two results disagree.
  const extra = remaining.filter(
    (match) =>
      !labels.some(
        (label) =>
          hasSameName(label, match) &&
          (label.status === "ignore" || pairs.get(label)?.status === match.status),
      ),
  );

  const scored = labels.filter(isScored);
  return {
    pairs: scored.flatMap((label) => {
      const match = pairs.get(label);
      return match ? [{ label, match }] : [];
    }),
    missed: scored.filter((label) => !pairs.has(label)),
    extra,
  };
}

const isScored = (label: Label): label is Label & { status: MatchStatus } =>
  label.status !== "ignore";

/** A count out of a total, kept separate so results from several cases can be added up. */
export interface Ratio {
  count: number;
  total: number;
}

export interface Summary {
  /** Expected requirements that were found. */
  found: Ratio;
  /** Reported requirements that the job really asks for. */
  genuine: Ratio;
  /** Found requirements with the right state. */
  correctStatus: Ratio;
  /** Found requirements correctly marked required or nice to have. */
  correctImportance: Ratio;
  /** Results marked "matched" that shouldn't be: the worst mistake, since users won't check them. */
  falselyMatched: Ratio;
}

export function summarize(scores: CaseScore[]): Summary {
  const pairs = scores.flatMap((score) => score.pairs);
  const extra = scores.flatMap((score) => score.extra);
  const missedCount = scores.flatMap((score) => score.missed).length;
  const withImportance = pairs.filter(({ label }) => label.importance !== "any");
  const matchedPairs = pairs.filter(({ match }) => match.status === "matched");
  const matchedExtra = extra.filter(({ status }) => status === "matched");

  return {
    found: { count: pairs.length, total: pairs.length + missedCount },
    genuine: { count: pairs.length, total: pairs.length + extra.length },
    correctStatus: {
      count: pairs.filter(({ label, match }) => label.status === match.status).length,
      total: pairs.length,
    },
    correctImportance: {
      count: withImportance.filter(({ label, match }) => label.importance === match.importance).length,
      total: withImportance.length,
    },
    falselyMatched: {
      count:
        matchedPairs.filter(({ label }) => label.status !== "matched").length + matchedExtra.length,
      total: matchedPairs.length + matchedExtra.length,
    },
  };
}
