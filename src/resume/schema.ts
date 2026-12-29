import { z } from "zod";

/**
 * The resolved resume: exactly the content that gets rendered, and nothing about how it looks.
 * Section order and styling belong to the template.
 */
export const text = z.string().trim().min(1, "Required");

/** Restricting protocols keeps `javascript:` and similar links out of the exported PDF. */
const link = z.url({
  protocol: /^(https?|mailto|tel)$/,
  error: "Enter a full link, such as https://example.com",
});

/** IDs let later phases trace a rendered bullet back to its source in the master profile. */
const bullet = z.strictObject({ id: text, text });

export const contact = z.strictObject({ text, url: link.optional() });

export const education = z.strictObject({
  title: text,
  dates: text.optional(),
  subtitle: text.optional(),
  score: text.optional(),
});

export const skillGroup = z.strictObject({ category: text, skills: z.array(text).min(1, "Add at least one skill") });

export const experience = z.strictObject({
  role: text,
  organization: text.optional(),
  dates: text.optional(),
  subtitle: text.optional(),
  bullets: z.array(bullet).default([]),
});

export const project = z.strictObject({
  name: text,
  technologies: z.array(text).default([]),
  bullets: z.array(bullet).default([]),
});

export const resumeSchema = z.strictObject({
  name: text,
  contacts: z.array(contact).default([]),
  summary: text.optional(),
  education: z.array(education).default([]),
  skills: z.array(skillGroup).default([]),
  experience: z.array(experience).default([]),
  projects: z.array(project).default([]),
  certifications: z.array(bullet).default([]),
  achievements: z.array(bullet).default([]),
});

export type Resume = z.infer<typeof resumeSchema>;
export type Bullet = z.infer<typeof bullet>;
