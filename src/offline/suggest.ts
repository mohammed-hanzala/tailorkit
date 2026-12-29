import { findSkill } from "../matching/skillCatalog.ts";
import { mentionsSkill } from "../matching/skillNames.ts";
import { meaningfulStems } from "./words.ts";

interface Question {
  id: string;
  label: string;
  anyOf: string[];
}

interface ProfileFact {
  id: string;
  source: string;
  text: string;
}

export interface Suggestion {
  requirementId: string;
  factId: string;
  reason: string;
}

const HIGHER_DEGREE = /\b(master|m\.?\s?(sc|a|tech|eng|com)\b|mba|ph\.?d|doctorate)/i;
const ANY_DEGREE = /\b(degree|bachelor|b\.?\s?(sc|a|tech|eng|e|com|s)\b)/i;

function suggestDegree(label: string, facts: ProfileFact[]): [ProfileFact, string] | undefined {
  const needed = label === "Degree" || label === "Bachelor's degree" ? [ANY_DEGREE, HIGHER_DEGREE]
    : label === "Diploma" ? [/diploma/i, ANY_DEGREE, HIGHER_DEGREE]
    : label === "Master's degree" ? [HIGHER_DEGREE]
    : label === "MBA" ? [/\bmba\b/i]
    : label === "PhD" ? [/ph\.?d|doctorate/i]
    : undefined;
  const fact = facts.find(({ source, text }) => source === "Education" && needed?.some((level) => level.test(text)));
  return fact && [fact, "Check that your subject and finish date fit what they ask for."];
}

function suggestRelatedSkill(anyOf: string[], facts: ProfileFact[]): [ProfileFact, string] | undefined {
  for (const wanted of anyOf) {
    for (const clue of findSkill(wanted)?.suggestedBy ?? []) {
      const fact = facts.find(({ text }) => mentionsSkill(text, clue));
      if (fact) {
        const reason = findSkill(clue) ? `${clue} often goes with ${wanted}.` : `This may show ${wanted}.`;
        return [fact, reason];
      }
    }
  }
  return undefined;
}

/** Looks for a sentence in the profile that shares most of the requirement's meaningful words. */
function suggestSimilarWords(wording: string, facts: ProfileFact[]): [ProfileFact, string] | undefined {
  const wanted = meaningfulStems(wording);
  if (wanted.size === 0 || findSkill(wording)) return undefined;
  const scored = facts.map((fact) => {
    const present = meaningfulStems(fact.text);
    return { fact, share: [...wanted].filter((word) => present.has(word)).length / wanted.size };
  });
  const best = scored.reduce((a, b) => (b.share > a.share ? b : a), { fact: facts[0]!, share: 0 });
  return best.share > 0.5 ? [best.fact, "This uses similar words. Check that it’s the same thing."] : undefined;
}

/** Finds profile facts worth asking the user about. It never decides that a requirement is met. */
export function suggestOffline(requirements: Question[], facts: ProfileFact[]): Suggestion[] {
  return requirements.flatMap(({ id, label, anyOf }) => {
    const [fact, reason] =
      suggestDegree(label, facts) ?? suggestRelatedSkill(anyOf, facts) ?? 
      anyOf.map((wording) => suggestSimilarWords(wording, facts)).find(Boolean) ??
      [];
    return fact && reason ? [{ requirementId: id, factId: fact.id, reason }] : [];
  });
}
