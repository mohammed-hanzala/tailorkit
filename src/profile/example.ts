import type { Profile } from "./schema.ts";

/** The facts that say something about a person. Skills are left out, since real people have the same ones. */
function listFacts(profile: Profile): string[] {
  const { name, contacts, summary, education, experience, projects, certifications, achievements } = profile;
  const texts = (items: { text: string }[]) => items.map(({ text }) => text);
  const facts = [
    name,
    ...texts(contacts),
    summary,
    ...education.map(({ title, subtitle }) => [title, subtitle].filter(Boolean).join(", ")),
    ...experience.flatMap(({ role, organization, bullets }) => [
      [role, organization].filter(Boolean).join(", "),
      ...texts(bullets),
    ]),
    ...projects.flatMap(({ name, bullets }) => [name, ...texts(bullets)]),
    ...texts(certifications),
    ...texts(achievements),
  ];
  return facts.filter((fact) => fact !== undefined);
}

/** Finds made-up facts from the example that are still in a profile, so they don't end up on a real resume. */
export function findExampleFacts(profile: Profile, example: Profile): string[] {
  const madeUp = new Set(listFacts(example));
  return listFacts(profile).filter((fact) => madeUp.has(fact));
}
