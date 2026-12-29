import type { Profile } from "../profile/schema.ts";

export const SUMMARY_ID = "summary";

/** A piece of resume text the user can hide or reword. */
export interface Line {
  id: string;
  section: string;
  /** The job or project it belongs to. */
  entry: string | null;
  /** The entry's own details, which a reworded line may mention. */
  context: string;
  text: string;
}

/** Lists the profile's summary and bullets in resume order. */
export function listLines(profile: Profile): Line[] {
  const { summary, experience, projects, certifications, achievements } = profile;
  const lines: Line[] = [];
  const add = (section: string, entry: string | null, context: string, bullets: { id: string; text: string }[]) =>
    lines.push(...bullets.map(({ id, text }) => ({ id, section, entry, context, text })));

  if (summary) add("Summary", null, "", [{ id: SUMMARY_ID, text: summary }]);
  for (const { role, organization, subtitle, bullets } of experience) {
    const title = [role, organization].filter(Boolean).join(", ");
    add("Experience", title, [title, subtitle].filter(Boolean).join(" "), bullets);
  }
  for (const { name, technologies, bullets } of projects) {
    add("Projects", name, [name, ...technologies].join(", "), bullets);
  }
  add("Certifications", null, "", certifications);
  add("Achievements", null, "", achievements);
  return lines;
}
