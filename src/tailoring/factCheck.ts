import { SKILLS } from "../matching/skillCatalog.ts";
import { mentionsSkill, namePattern } from "../matching/skillNames.ts";
import { meaningfulStems, stem } from "../offline/words.ts";
import type { Line } from "./lines.ts";

export interface Concern {
  /** "confirm" blocks the export until the user says it's true. "note" is only advice. */
  level: "confirm" | "note";
  message: string;
}

const NUMBERS = /\d[\d,.]*\d|\d/g;
const NUMBER_WORDS = /\b(two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?|thousands?|millions?|billions?|doubled|tripled|quadrupled|halved|half)\b/gi;

/** Verbs that claim more responsibility than taking part. */
const LEADING = /\b(led|lead|managed|directed|headed|oversaw|supervised|spearheaded|architected|founded|owned|pioneered|championed|mentored|coordinated)\b/gi;

/** Words that claim an outcome. */
const RESULTS = /\b(increas|reduc|improv|boost|cut|sav|grew|grow|decreas|accelerat|optimi[sz]|enhanc|streamlin|maximi[sz]|generat|result(?:ing|ed) in)\w*/gi;

const unique = (words: string[]) => [...new Set(words)];
const quoteList = (words: string[]) => words.map((word) => `“${word}”`).join(", ");
const findAll = (text: string, pattern: RegExp) => unique(text.match(pattern) ?? []);

/** Names in the middle of a sentence. The first word is always capitalized, so it proves nothing. */
const findNames = (text: string) => findAll(text, /(?<=[\p{Ll}\p{N},;:)]\s)\p{Lu}[\p{L}\p{N}+#.-]*[\p{L}\p{N}+#]/gu);

const MANY_NEW_WORDS = 4;

/** Words the edit adds that aren't in the line or its job. */
function countNewWords(line: Line, edited: string): number {
  const before = meaningfulStems(`${line.text} ${line.context}`);
  return [...meaningfulStems(edited)].filter((word) => !before.has(word)).length;
}

/**
 * Compares a reworded line with the original and reports claims the original doesn't make.
 * It catches new numbers, skills, names, leadership and results. It can't judge meaning, so the
 * user always sees the full difference too.
 */
export function checkEdit(line: Line, edited: string): Concern[] {
  const known = `${line.text} ${line.context}`;
  const knownStems = new Set((known.match(/[\p{L}]+/gu) ?? []).map(stem));
  const concerns: Concern[] = [];
  const confirm = (words: string[], message: (list: string) => string) => {
    if (words.length > 0) concerns.push({ level: "confirm", message: message(quoteList(words)) });
  };

  const knownNumbers = new Set(findAll(known, NUMBERS));
  const numbers = findAll(edited, NUMBERS).filter((number) => !knownNumbers.has(number));
  const isNewWord = (word: string) => !knownStems.has(stem(word));
  confirm([...numbers, ...findAll(edited, NUMBER_WORDS).filter(isNewWord)], (list) => `New number: ${list}. Is it accurate?`);

  const skills = SKILLS.filter(
    ({ name, names }) => names.some((option) => namePattern(option).test(edited)) && !mentionsSkill(known, name),
  ).map(({ name }) => name);
  confirm(skills, (list) => `New skill: ${list}. Did you use it for this?`);

  const names = findNames(edited).filter(
    (name) => isNewWord(name) && !known.toLowerCase().includes(name.toLowerCase()) && !skills.some((skill) => mentionsSkill(name, skill) || skill.includes(name)),
  );
  confirm(names, (list) => `New name: ${list}. Is it right?`);

  confirm(findAll(edited, LEADING).filter(isNewWord), (list) => `Bigger role: ${list}. Is that what you did?`);
  confirm(findAll(edited, RESULTS).filter(isNewWord), (list) => `New result: ${list}. Did that happen?`);

  // The checks above only know certain kinds of claim, so a lot of new wording always needs a look.
  if (countNewWords(line, edited) >= MANY_NEW_WORDS) {
    concerns.push({ level: "confirm", message: "A lot of new wording. Is all of it true?" });
  }

  const lostNumbers = findAll(line.text, NUMBERS).filter((number) => !findAll(edited, NUMBERS).includes(number));
  if (lostNumbers.length > 0) {
    concerns.push({ level: "note", message: `This drops ${quoteList(lostNumbers)}. Numbers usually make a line stronger.` });
  }
  return concerns;
}
