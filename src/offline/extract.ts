import { SKILLS, type CatalogSkill } from "../matching/skillCatalog.ts";
import { namePattern } from "../matching/skillNames.ts";
import type { RawRequirement } from "../matching/extractRequirements.ts";
import { readJob, type RequirementSentence } from "./readJob.ts";

interface FoundSkill {
  skill: CatalogSkill;
  start: number;
  end: number;
}

const NUMBER = String.raw`(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)`;
const YEARS = new RegExp(String.raw`(?:at least |minimum (?:of )?|over )?${NUMBER}(?:\s*(?:-|–|to)\s*${NUMBER})?\+?\s*years?['’]?`, "i");
const DEGREE = /\b(bachelor|master|ph\.?d|doctorate|mba|degree|diploma)\b|\bB\.\s?(E|A|Sc|S|Com)\b|\bB\.?Tech\b/i;
const CERTIFICATION = /\bcertifi(ed|cation)\b/i;

/** "Go to", "React quickly": everyday verbs that only look like skills because they start a sentence. */
const STARTS_AS_VERB = /^(Go|React|Express|Excel|Spark|Sketch) (?!and |or |developer|engineer|experience|skills|is |for )[a-z]/;

/** Prepared once, because compiling hundreds of patterns for every sentence is slow. */
const SKILL_PATTERNS = SKILLS.flatMap((skill) =>
  skill.names.map((name) => {
    const { source, flags } = namePattern(name);
    return { skill, length: name.length, firstWord: name.toLowerCase().split(" ")[0]!, pattern: new RegExp(source, `${flags}g`) };
  }),
).sort((a, b) => b.length - a.length);

/** Finds the sentence's known skills in order. Longer names win, so "React Native" isn't also "React". */
function findSkills(text: string): FoundSkill[] {
  const found: FoundSkill[] = [];
  const lowerCased = text.toLowerCase();
  for (const { skill, firstWord, pattern } of SKILL_PATTERNS) {
    // A plain search rules out most names far faster than their patterns do.
    if (!lowerCased.includes(firstWord)) continue;
    for (const { index: start, 0: match } of text.matchAll(pattern)) {
      const end = start + match.length;
      const overlaps = found.some((other) => start < other.end && end > other.start);
      const isRepeat = found.some((other) => other.skill === skill);
      const isVerb = start === 0 && STARTS_AS_VERB.test(text);
      if (!overlaps && !isRepeat && !isVerb) found.push({ skill, start, end });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

const LIST_SEPARATOR = /^\s*(,|\/|&|and|or|and\/or|,\s*(and|or))\s*$/i;
/** The same, with a few words in between: "automated tests before, in Jest or Cypress". */
const CHOICES_FOLLOW = /^\W*(\w+\W+){0,3}(such as|like|with|using|in)\s+$/i;
const OR_SIMILAR = /^,?\s+or\s+(something|similar|equivalent|another|other)/i;
const PICK_ONE = /\b(one( or more)?|any|either|at least one) of\b/i;
const EXAMPLES_FOLLOW = /^s?\s*(\(|:|,?\s*(such as|like|e\.g\.,?|for example|with|using|in)|\s[-–])\s*\(?(e\.g\.,?\s*)?$/i;

/** Groups skills into requirements: one per skill, except that "Java or Go" is a single choice. */
function groupChoices(text: string, found: FoundSkill[]): CatalogSkill[][] {
  const lists: { items: FoundSkill[]; isChoice: boolean }[] = [];
  for (const item of found) {
    const list = lists.at(-1);
    const between = list && text.slice(list.items.at(-1)!.end, item.start);
    if (list && between !== undefined && LIST_SEPARATOR.test(between)) {
      list.items.push(item);
      list.isChoice ||= /\bor\b|\//i.test(between);
    } else {
      lists.push({ items: [item], isChoice: PICK_ONE.test(text.slice(0, item.start)) });
    }
  }

  for (const list of lists) list.isChoice ||= OR_SIMILAR.test(text.slice(list.items.at(-1)!.end));

  const groups: CatalogSkill[][] = [];
  for (let index = 0; index < lists.length; index++) {
    const { items, isChoice } = lists[index]!;
    const last = items.at(-1)!;
    const next = lists[index + 1];
    const separate = items.map(({ skill }) => [skill]);

    // "A cloud provider (AWS or Azure)" is one requirement that any of the examples meets.
    const between = next && text.slice(last.end, next.items[0]!.start);
    const hasExamples =
      between !== undefined &&
      last.skill.isBroad &&
      ((EXAMPLES_FOLLOW.test(between) && (next!.isChoice || next!.items.length === 1)) ||
        (CHOICES_FOLLOW.test(between) && next!.isChoice));
    if (hasExamples) {
      groups.push(...separate.slice(0, -1), [last.skill, ...next!.items.map(({ skill }) => skill)]);
      index++;
    } else if (isChoice) {
      groups.push(items.map(({ skill }) => skill));
    } else {
      groups.push(...separate);
    }
  }
  return groups;
}

/** Phrases that lead up to a skill without being part of it. */
const LEAD_IN = new RegExp(
  String.raw`^(?:${[
    "you(?:['’]ll| will)? (?:also )?(?:must |should |need to |need |will )?(?:have|are|can|know|be|hold|understand|bring|speak)?",
    "we (?:need|expect|require)(?: you to)?", "must (?:have|be|hold)?", "the post requires", "requires?", "needs?", "currently",
    "strong", "solid", "good", "great", "excellent", "proven", "hands-on", "working", "basic", "advanced", "deep", "clear", "fluent", "full", "some", "any", "relevant", "professional", "previous", "prior", "demonstrable",
    "a", "an", "the", "your", "ability to", "able to", "willingness to", "track record (?:of|in)", "record of",
    "(?:experience|knowledge|understanding|familiarity|proficiency|exposure|confidence|competence|expertise|skills?|background|grasp|command)(?: (?:with|in|of|using|to|on|as))?",
    "(?:familiar|comfortable|confident|proficient|experienced|skilled)(?: (?:with|in|at|using))?",
    `${YEARS.source}(?: of| in| as)?`, "of", "in", "with", "at least", "ideally", "preferably", "also", "competent", "conversational", "speak", "hold",
  ].join("|")})\s+`,
  "i",
);

const MAX_LABEL_WORDS = 9;

/** Turns "Strong experience of closing the monthly accounts." into "Closing the monthly accounts". */
function toLabel(text: string): string {
  let label = text.replace(/^["“'(]+/, "");
  for (let before = ""; before !== label; ) {
    before = label;
    label = label.replace(LEAD_IN, "");
  }
  label = label
    .replace(/\s*(\(|[,–—]|\s-\s|\b(such as|including|e\.g\.|for (people|small|the)|to people|would be|is (a|an|required|essential|highly|desirable|preferred|useful)|are (a|required|essential)))(.|\s)*$/i, "")
    .replace(/[.!?:;"”)\s]+$/, "")
    .split(/\s+/).slice(0, MAX_LABEL_WORDS).join(" ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Splits "schematics and oscilloscopes" into two requirements, but keeps longer phrases whole. */
function toRequirements(text: string): { label: string; anyOf: string[] }[] {
  const label = toLabel(text);
  if (label.length < 2 || /^(it|them|this|that|these|those)$/i.test(label)) return [];
  const capitalize = (part: string) => part.charAt(0).toUpperCase() + part.slice(1);
  const parts = label.split(/,\s*(?:and\s+)?|\s+and\s+(?=\S+ing\b)|\s+(?:and|&)\s+/);
  // "Analytical and logical thinking" is one thing; its first part means nothing alone.
  const startsWithAdjective = /(al|ive|ic|ful|ous)$/.test(parts[0]!);
  const isList = parts.length > 1 && !startsWithAdjective && parts.every((part) => part.split(" ").length <= 2 || /^\w+ing\b/i.test(part));
  if (isList) return parts.map((part) => ({ label: capitalize(part), anyOf: [capitalize(part)] }));

  const choices = label.replace(/ (team|role|environment)$/i, "").split(/,\s*(?:or\s+)?|\s+or\s+/);
  const isChoice = choices.length > 1 && choices.every((choice) => choice.split(" ").length <= 2);
  return [{ label, anyOf: isChoice ? choices.map(capitalize) : [label] }];
}

function degreeLabel(text: string): string {
  if (/\bMBA\b/.test(text)) return "MBA";
  if (/ph\.?d|doctorate/i.test(text)) return "PhD";
  // "Bachelor's or master's degree" is met by the lower one.
  if (/bachelor|\bB\.\s?(E|A|Sc|S|Com)\b|\bB\.?Tech\b/i.test(text)) return "Bachelor's degree";
  if (/master/i.test(text)) return "Master's degree";
  return /diploma/i.test(text) ? "Diploma" : "Degree";
}

const NOT_A_NAME = /^(I|We|You|Our|The|This|A|An|And|Or|Experience|Knowledge|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|UK|US|EU|USA|AI|IT)$/;

/** Capitalized words that aren't in the catalog, such as a product we don't know. */
function findUnknownNames(text: string, found: FoundSkill[]): FoundSkill[] {
  const names = text.matchAll(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}\p{N}+#.]*(?:\s\p{Lu}[\p{L}\p{N}+#.]*)*/gu);
  return [...names].flatMap(({ index: start, 0: match }) => {
    const name = match.replace(/\.$/, "");
    const end = start + name.length;
    const isKnown = found.some((other) => start < other.end && end > other.start);
    // Every sentence starts with a capital, so there it only counts for names like "I2C" or "QGIS".
    const startsSentence = /^\W*$/.test(text.slice(0, start));
    const looksLikeName = !startsSentence || /^[\p{Lu}\p{N}]{2,}$/u.test(name);
    if (isKnown || !looksLikeName || NOT_A_NAME.test(name)) return [];
    const skill = { name, names: [name], category: "Other", isBroad: false, suggestedBy: [] };
    return [{ skill, start, end }];
  });
}

/** Introduces a tool in running text, where most capitalized words are people or places. */
const NAMES_A_TOOL = /\b(with|used|using|in|know|knowledge of|experience of)\s+$/i;

function findAllNames({ text, isListed, isBackground }: RequirementSentence): FoundSkill[] {
  const known = findSkills(text);
  if (isBackground || /\b(such as|e\.g\.|for example)\b/i.test(text)) return known;
  const unknown = findUnknownNames(text, known);
  const all = [...known, ...unknown].sort((a, b) => a.start - b.start);
  if (isListed) return all;
  return all.filter((item, index) => {
    if (known.includes(item) || NAMES_A_TOOL.test(text.slice(0, item.start))) return true;
    const previous = all[index - 1];
    return previous !== undefined && LIST_SEPARATOR.test(text.slice(previous.end, item.start));
  });
}

/** Parts of a list that state a separate requirement in words: "Rust, experience of lab testing". */
function findOtherParts(text: string, found: FoundSkill[]): string[] {
  const parts = text.matchAll(/(?:^|,|\band\b)\s*((?:experience|knowledge|understanding|hold|holding)\b[^,.;]*)/gi);
  return [...parts].flatMap(({ index, 0: whole, 1: part }) =>
    found.some(({ start, end }) => start < index + whole.length && end > index) ? [] : [part!],
  );
}

function readSentence(sentence: RequirementSentence): RawRequirement[] {
  const { text, importance, isListed, isBackground } = sentence;
  const base = { importance, qualifier: YEARS.exec(text)?.[0] ?? null, quote: text };
  const toRequirement = (label: string, anyOf = [label]) => ({ ...base, label, anyOf });

  if (DEGREE.test(text) && !isBackground) return [toRequirement(degreeLabel(text))];

  if (isListed && CERTIFICATION.test(text)) return [toRequirement(toLabel(text))];

  const found = findAllNames(sentence);
  if (found.length > 0) {
    const named = groupChoices(text, found).map((skills) => {
      const names = skills.map(({ name }) => name);
      return toRequirement(names.join(" or "), names);
    });
    const others = findOtherParts(text, found).flatMap(toRequirements);
    return [...named, ...others.map(({ label, anyOf }) => toRequirement(label, anyOf))];
  }
  if (isBackground) return [];

  // Outside a list, only trust phrases that clearly introduce a requirement.
  const passage = isListed
    ? text
    : /\b(?:experience (?:with|in|of|using|managing)|knowledge of|familiarity with|track record of|requires|be able to|able to|skills in)\b.*/i.exec(text)?.[0];
  return passage ? toRequirements(passage).map(({ label, anyOf }) => toRequirement(label, anyOf)) : [];
}

/** Keeps one entry per requirement, preferring "required" and any qualifier over their absence. */
function mergeRepeats(requirements: RawRequirement[]): RawRequirement[] {
  const byLabel = new Map<string, RawRequirement>();
  for (const requirement of requirements) {
    const key = requirement.label.toLowerCase();
    const earlier = byLabel.get(key);
    if (!earlier) byLabel.set(key, requirement);
    else if (earlier.importance === "preferred" && requirement.importance === "required") byLabel.set(key, requirement);
    else if (!earlier.qualifier && requirement.qualifier && earlier.importance === requirement.importance) byLabel.set(key, requirement);
  }
  return [...byLabel.values()];
}

/** Finds what a job asks for using word lists and sentence patterns. */
export function extractOffline(jobDescription: string): RawRequirement[] {
  return mergeRepeats(readJob(jobDescription).flatMap(readSentence));
}
