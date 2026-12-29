import type { Profile } from "../profile/schema.ts";

/**
 * Keeps the IDs of entries that are already in the current profile, so that wording changes and hidden
 * lines in existing applications still apply after a new import.
 */
export function reuseIds(imported: Profile, current: Profile): Profile {
  const match = <Item extends { id: string }>(items: Item[], existing: Item[], keyOf: (item: Item) => string): Item[] => {
    const ids = new Map(existing.map((item) => [keyOf(item).toLowerCase(), item.id]));
    return items.map((item) => {
      const key = keyOf(item).toLowerCase();
      const id = ids.get(key);
      ids.delete(key);
      return id ? { ...item, id } : item;
    });
  };
  const textOf = ({ text }: { text: string }) => text;
  const allBullets = (entries: { bullets: Profile["certifications"] }[]) => entries.flatMap(({ bullets }) => bullets);
  const withBullets = <Entry extends { id: string; bullets: Profile["certifications"] }>(items: Entry[], existing: Entry[]) =>
    items.map((item) => ({ ...item, bullets: match(item.bullets, allBullets(existing), textOf) }));

  return {
    ...imported,
    contacts: match(imported.contacts, current.contacts, textOf),
    education: match(imported.education, current.education, ({ title, subtitle }) => `${title}|${subtitle}`),
    skills: match(imported.skills, current.skills, ({ category }) => category),
    experience: withBullets(
      match(imported.experience, current.experience, ({ role, organization }) => `${role}|${organization}`),
      current.experience,
    ),
    projects: withBullets(match(imported.projects, current.projects, ({ name }) => name), current.projects),
    certifications: match(imported.certifications, current.certifications, textOf),
    achievements: match(imported.achievements, current.achievements, textOf),
  };
}
