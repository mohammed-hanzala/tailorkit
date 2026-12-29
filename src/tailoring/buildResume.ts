import { findSkill } from "../matching/skillCatalog.ts";
import { isSameSkill } from "../matching/skillNames.ts";
import type { Match } from "../matching/types.ts";
import { profileToResume, type Profile } from "../profile/schema.ts";
import type { Bullet, Resume } from "../resume/schema.ts";
import { SUMMARY_ID } from "./lines.ts";
import type { ReviewLine } from "./review.ts";
import type { Tailoring } from "./types.ts";

type SkillGroups = Resume["skills"];

/** Adds the skills the user confirmed, then moves the ones this job asks for to the front. */
function tailorSkills(groups: SkillGroups, matches: Match[], tailoring: Tailoring): SkillGroups {
  const result = groups.map((group) => ({ ...group, skills: [...group.skills] }));

  for (const { id } of matches) {
    const answer = tailoring.answers[id];
    if (!answer?.have || !answer.listed) continue;
    const { skill, category } = answer.listed;
    if (result.some(({ skills }) => skills.some((listed) => isSameSkill(listed, skill)))) continue;
    const group = result.find((candidate) => candidate.category.toLowerCase() === category.toLowerCase());
    if (group) group.skills.push(skill);
    else result.push({ category, skills: [skill] });
  }

  const isWanted = (skill: string) => matches.some(({ anyOf }) => anyOf.some((name) => isSameSkill(name, skill)));
  return result.map(({ category, skills }) => ({
    category,
    skills: [...skills.filter(isWanted), ...skills.filter((skill) => !isWanted(skill))],
  }));
}

/** Builds the resume for one job. Only the profile and the user's own decisions go into it. */
export function buildResume(
  profile: Profile,
  lines: ReviewLine[],
  matches: Match[],
  tailoring: Tailoring,
): Resume {
  const byId = new Map(lines.map((line) => [line.id, line]));
  const tailorBullets = (bullets: Bullet[]) =>
    bullets.flatMap(({ id }) => {
      const line = byId.get(id);
      return line && !line.isHidden ? [{ id, text: line.current }] : [];
    });
  const bestScore = (bullets: Bullet[]) => Math.max(0, ...bullets.map(({ id }) => byId.get(id)?.score ?? 0));

  const resume = profileToResume(profile);
  const summary = byId.get(SUMMARY_ID);

  return {
    ...resume,
    summary: summary && !summary.isHidden ? summary.current : undefined,
    skills: tailorSkills(resume.skills, matches, tailoring),
    experience: resume.experience.map((job) => ({ ...job, bullets: tailorBullets(job.bullets) })),
    // Jobs stay in date order. Projects have no dates, so the most relevant can go first.
    projects: resume.projects
      .map((project) => ({ project, score: bestScore(project.bullets) }))
      .sort((a, b) => b.score - a.score)
      .map(({ project }) => ({ ...project, bullets: tailorBullets(project.bullets), hadBullets: project.bullets.length > 0 }))
      .filter(({ bullets, hadBullets }) => bullets.length > 0 || !hadBullets)
      .map(({ hadBullets: _hadBullets, ...project }) => project),
    certifications: tailorBullets(resume.certifications),
    achievements: tailorBullets(resume.achievements),
  };
}

/** True of many people, but not worth a place in a skills list. */
const TOO_GENERAL = new Set(["Programming", "Software development", "Security", "Reporting", "Data analysis"]);

/** Picks the user's own skill group that best suits a new skill, or null if it shouldn't be listed. */
export function suggestCategory(name: string, groups: SkillGroups): string | null {
  const skill = findSkill(name);
  if (!skill || skill.category === "People Skills" || TOO_GENERAL.has(skill.name)) return null;
  const { category } = skill;
  const countSimilar = ({ skills }: SkillGroups[number]) =>
    skills.filter((name) => findSkill(name)?.category === category).length;
  const best = [...groups].sort((a, b) => countSimilar(b) - countSimilar(a))[0];
  return best && countSimilar(best) > 0 ? best.category : category;
}
