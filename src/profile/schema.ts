import { z } from "zod";
import {
  contact,
  education,
  experience,
  project,
  resumeSchema,
  skillGroup,
  text,
  type Resume,
} from "../resume/schema.ts";

/**
 * The master profile: every true fact about the user, from which resumes are built.
 * It mirrors the resume, plus a stable ID on each entry so tailoring can refer back to it.
 */
const id = { id: text };

export const profileSchema = resumeSchema.extend({
  contacts: z.array(contact.extend(id)).default([]),
  education: z.array(education.extend(id)).default([]),
  skills: z.array(skillGroup.extend(id)).default([]),
  experience: z.array(experience.extend(id)).default([]),
  projects: z.array(project.extend(id)).default([]),
});

export type Profile = z.infer<typeof profileSchema>;

export const emptyProfile: Profile = {
  name: "",
  contacts: [],
  education: [],
  skills: [],
  experience: [],
  projects: [],
  certifications: [],
  achievements: [],
};

/** Whether there is anything to put on a resume below the name and contact details. */
export function hasContent(profile: Profile): boolean {
  const { education, skills, experience, projects, certifications, achievements } = profile;
  return [education, skills, experience, projects, certifications, achievements].some((list) => list.length > 0);
}

function withoutId<T extends { id: string }>({ id: _id, ...rest }: T): Omit<T, "id"> {
  return rest;
}

/** Builds an untailored resume containing everything in the profile. */
export function profileToResume(profile: Profile): Resume {
  return {
    ...profile,
    contacts: profile.contacts.map(withoutId),
    education: profile.education.map(withoutId),
    skills: profile.skills.map(withoutId),
    experience: profile.experience.map(withoutId),
    projects: profile.projects.map(withoutId),
  };
}

/** Gives a resume's entries the IDs a profile needs. */
export function resumeToProfile(resume: Resume): Profile {
  const withIds = <T extends object>(prefix: string, items: T[]) =>
    items.map((item, index) => ({ ...item, id: `${prefix}-${index + 1}` }));
  return {
    ...resume,
    contacts: withIds("contact", resume.contacts),
    education: withIds("education", resume.education),
    skills: withIds("skills", resume.skills),
    experience: withIds("experience", resume.experience),
    projects: withIds("project", resume.projects),
  };
}
