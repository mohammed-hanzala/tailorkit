import { readdir, readFile } from "node:fs/promises";
import { basename } from "node:path";
import { normalizeText } from "../src/import/normalize.ts";
import { sortResume } from "../src/import/sortResume.ts";
import type { Profile } from "../src/profile/schema.ts";

/*
 * Measures how well pasted resumes are sorted: pnpm run eval:import [dev|unseen]
 * Only the "dev" resumes may be used to improve the rules. Every resume here is made up.
 */

const folder = process.argv[2] ?? "dev";
const ROOT = `evals/resumes/${folder}`;

interface Expected {
  name: string;
  contacts: string[];
  hasSummary: boolean;
  experience: { role: string; organization: string; dates: string; bullets: number }[];
  projects: { name: string; bullets: number }[];
  education: { title: string; subtitle: string | null; dates: string }[];
  skills: string[];
  certifications: number;
  achievements: number;
}

type Checks = [label: string, isRight: boolean][];

function check(profile: Profile, expected: Expected): Checks {
  const jobs = expected.experience.flatMap((job, index): Checks => {
    const found = profile.experience[index];
    const label = `job ${index + 1}`;
    return [
      [`${label} role: ${found?.role}`, found?.role === job.role],
      [`${label} employer: ${found?.organization}`, found?.organization === job.organization],
      [`${label} dates: ${found?.dates}`, found?.dates === job.dates],
      [`${label} bullets: ${found?.bullets.length}`, found?.bullets.length === job.bullets],
    ];
  });
  const projects = expected.projects.flatMap((project, index): Checks => {
    const found = profile.projects[index];
    return [
      [`project ${index + 1} name: ${found?.name}`, found?.name === project.name],
      [`project ${index + 1} bullets: ${found?.bullets.length}`, found?.bullets.length === project.bullets],
    ];
  });
  const education = expected.education.flatMap((entry, index): Checks => {
    const found = profile.education[index];
    return [
      [`education ${index + 1} title: ${found?.title}`, found?.title === entry.title],
      [`education ${index + 1} school: ${found?.subtitle}`, entry.subtitle ? !!found?.subtitle?.startsWith(entry.subtitle) : !found?.subtitle],
      [`education ${index + 1} dates: ${found?.dates}`, found?.dates === entry.dates],
    ];
  });
  const contacts = profile.contacts.map(({ text }) => text);
  const skills = profile.skills.flatMap((group) => group.skills);
  return [
    [`name: ${profile.name}`, profile.name === expected.name],
    ...expected.contacts.map((text): Checks[number] => [`contact ${text} (${contacts.join(" / ")})`, contacts.includes(text)]),
    [`contacts: ${contacts.length}`, contacts.length === expected.contacts.length],
    [`summary: ${profile.summary?.slice(0, 40)}`, !!profile.summary === expected.hasSummary],
    ...jobs,
    [`jobs: ${profile.experience.length}`, profile.experience.length === expected.experience.length],
    ...projects,
    [`projects: ${profile.projects.length}`, profile.projects.length === expected.projects.length],
    ...education,
    [`education entries: ${profile.education.length}`, profile.education.length === expected.education.length],
    ...expected.skills.map((skill): Checks[number] => [`skill ${skill}`, skills.includes(skill)]),
    [`skills: ${skills.length}`, skills.length === expected.skills.length],
    [`certifications: ${profile.certifications.length}`, profile.certifications.length === expected.certifications],
    [`achievements: ${profile.achievements.length}`, profile.achievements.length === expected.achievements],
  ];
}

let right = 0;
let total = 0;
for (const file of (await readdir(ROOT)).filter((name) => name.endsWith(".txt"))) {
  const name = basename(file, ".txt");
  const text = normalizeText(await readFile(`${ROOT}/${file}`, "utf8"), { isWrapped: true });
  const expected = JSON.parse(await readFile(`${ROOT}/${name}.json`, "utf8")) as Expected;
  const checks = check(sortResume({ text, links: [] }), expected);
  const wrong = checks.filter(([, isRight]) => !isRight);
  right += checks.length - wrong.length;
  total += checks.length;
  console.log(`${name}: ${checks.length - wrong.length}/${checks.length}`);
  for (const [label] of wrong) console.log(`  wrong  ${label}`);
}
console.log(`\n${folder}: ${right}/${total} details right (${Math.round((right / total) * 100)}%)`);
