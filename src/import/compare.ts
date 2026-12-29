import type { Profile } from "../profile/schema.ts";
import { findSection } from "./sections.ts";

/** Labels that are dropped on purpose, such as "Phone:" before a number. */
const LABELS = new Set(
  "phone tel telephone mobile cell email e mail address location name website web cv resume résumé curriculum vitae technologies technology tech stack built with tools used and at".split(" "),
);

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#]*/gu) ?? [];

/** Every text in a profile, grouped by the entry it belongs to. */
function listTexts(profile: Profile): string[][] {
  const { name, contacts, summary, education, skills, experience, projects, certifications, achievements } = profile;
  const texts = (bullets: { text: string }[]) => bullets.map(({ text }) => text);
  return [
    [name],
    ...contacts.map(({ text, url }) => [text, url ?? ""]),
    [summary ?? ""],
    ...education.map(({ title, subtitle, dates, score }) => [title, subtitle ?? "", dates ?? "", score ?? ""]),
    ...skills.map((group) => [group.category, ...group.skills]),
    ...experience.map(({ role, organization, dates, subtitle, bullets }) => [
      role, organization ?? "", dates ?? "", subtitle ?? "", ...texts(bullets),
    ]),
    ...projects.map((project) => [project.name, ...project.technologies, ...texts(project.bullets)]),
    ...[...certifications, ...achievements].map(({ text }) => [text]),
  ];
}

/**
 * Finds the lines of the original that aren't in the profile, by index. It compares words rather than
 * trusting the sorting rules, so it also catches what they lose.
 */
export function findUnplacedLines(lines: string[], profile: Profile): Set<number> {
  const entries = listTexts(profile).map((texts) => new Set(texts.flatMap(wordsOf)));
  const isPlaced = (part: string) => {
    const words = wordsOf(part).filter((word) => !LABELS.has(word));
    return entries.some((entry) => words.every((word) => entry.has(word)));
  };
  return new Set(
    lines.flatMap((line, index) =>
      !line || findSection(line) || line.split(/\t|\s[|•·]\s/).every(isPlaced) ? [] : [index],
    ),
  );
}

/** Finds texts in the profile with words that the original doesn't have, which a chatbot may have made up. */
export function findAddedTexts(original: string, profile: Profile): string[] {
  const known = new Set(wordsOf(original));
  const categories = new Set(profile.skills.map(({ category }) => category));
  // Contact details are never sent to a chatbot, and their links are worked out from the text.
  const added = listTexts({ ...profile, contacts: [] })
    .flat()
    .filter((text) => !categories.has(text) && wordsOf(text).some((word) => !known.has(word)));
  return [...new Set(added)];
}
