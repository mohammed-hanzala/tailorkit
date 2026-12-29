import type { Profile } from "../../profile/schema.ts";

type ListName = { [Key in keyof Profile]-?: NonNullable<Profile[Key]> extends unknown[] ? Key : never }[keyof Profile];

/** The parts of the profile form. Each ID is also the address of its section on the page. */
export const PROFILE_SECTIONS: { id: string; label: string; list?: ListName }[] = [
  { id: "about", label: "About you" },
  { id: "skills", label: "Skills", list: "skills" },
  { id: "experience", label: "Experience", list: "experience" },
  { id: "projects", label: "Projects", list: "projects" },
  { id: "education", label: "Education", list: "education" },
  { id: "certifications", label: "Certifications", list: "certifications" },
  { id: "achievements", label: "Achievements", list: "achievements" },
];
