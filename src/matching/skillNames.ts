import { findSkill, simplifyName } from "./skillCatalog.ts";

/** All known spellings of a skill, including the one given. */
export function skillNames(skill: string): string[] {
  return [skill, ...(findSkill(skill)?.names ?? [])];
}

export function isSameSkill(a: string, b: string): boolean {
  const target = simplifyName(b);
  return skillNames(a).some((name) => simplifyName(name) === target);
}

/** Names that are also everyday words ("go", "excel at"), so their capital letter matters. */
const EVERYDAY_WORDS = new Set([
  "react", "express", "rust", "swift", "spark", "excel", "flask", "node", "rails", "spring", "sketch", "dart",
  "helm", "assembly", "security", "sass", "julia", "agile", "looker", "ruby", "python", "java", "polish", "keras",
]);

const patterns = new Map<string, RegExp>();

/** Matches a name as a whole word, so "Java" isn't found in "JavaScript" or "C" in "C++". */
export function namePattern(name: string): RegExp {
  const cached = patterns.get(name);
  if (cached) return cached;
  const escaped = name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&").replace(/\s+/g, "\\s+");
  // Short names are mostly abbreviations, which are only recognizable in capitals.
  const isCaseSensitive = name.length <= 3 || EVERYDAY_WORDS.has(name.toLowerCase());
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}+#.])${escaped}(?![\\p{L}\\p{N}+#]|\\.\\p{L})`,
    isCaseSensitive ? "u" : "iu",
  );
  patterns.set(name, pattern);
  return pattern;
}

export function mentionsSkill(text: string, skill: string): boolean {
  const lowerCased = text.toLowerCase();
  return skillNames(skill).some(
    // A plain search rules out most names far faster than their patterns do.
    (name) => lowerCased.includes(name.toLowerCase().split(/\s/)[0]!) && namePattern(name).test(text),
  );
}
