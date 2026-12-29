import type { Profile } from "../profile/schema.ts";

export interface Fact {
  id: string;
  /** Where in the profile it comes from, for showing to the user. */
  source: string;
  text: string;
  /** Set when the fact is a single named skill rather than a sentence. */
  isSkill: boolean;
}

/** Lists everything in the profile that could show a skill. Leaves out the name and contacts. */
export function collectFacts(profile: Profile): Fact[] {
  const facts: Omit<Fact, "id">[] = [];
  const add = (source: string, text: string | undefined, isSkill = false) => {
    if (text) facts.push({ source, text, isSkill });
  };

  for (const { category, skills } of profile.skills) {
    for (const skill of skills) add(`Skills: ${category}`, skill, true);
  }
  for (const { name, technologies, bullets } of profile.projects) {
    for (const technology of technologies) add(`Project: ${name}`, technology, true);
    for (const { text } of bullets) add(`Project: ${name}`, text);
  }
  for (const { role, organization, dates, subtitle, bullets } of profile.experience) {
    const title = [role, organization].filter(Boolean).join(", ");
    add("Experience", dates ? `${title} (${dates})` : title);
    add(title, subtitle);
    for (const { text } of bullets) add(title, text);
  }
  for (const { title, dates, subtitle, score } of profile.education) {
    add("Education", [title, subtitle, dates, score].filter(Boolean).join(", "));
  }
  add("Summary", profile.summary);
  for (const { text } of profile.certifications) add("Certifications", text);
  for (const { text } of profile.achievements) add("Achievements", text);

  return facts.map((fact, index) => ({ id: `f${index + 1}`, ...fact }));
}
