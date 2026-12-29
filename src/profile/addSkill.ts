import { isSameSkill } from "../matching/skillNames.ts";
import type { Profile } from "./schema.ts";

export interface ListedSkill {
  skill: string;
  category: string;
}

export const hasSkill = ({ skills }: Pick<Profile, "skills">, name: string) =>
  skills.some((group) => group.skills.some((listed) => isSameSkill(listed, name)));

/** Adds a skill to its group, creating the group if needed. Skills already listed under any name are left alone. */
export function addSkill(profile: Profile, { skill, category }: ListedSkill): Profile {
  if (hasSkill(profile, skill)) return profile;
  const isGroup = (group: Profile["skills"][number]) => group.category.toLowerCase() === category.toLowerCase();
  const skills = profile.skills.some(isGroup)
    ? profile.skills.map((group) => (isGroup(group) ? { ...group, skills: [...group.skills, skill] } : group))
    : [...profile.skills, { id: crypto.randomUUID(), category, skills: [skill] }];
  return { ...profile, skills };
}
