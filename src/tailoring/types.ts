import { z } from "zod";

/** The user's answer to "do you have this?" */
export const skillAnswerSchema = z.object({
  have: z.boolean(),
  /** Where to list it on this resume, or null to keep it off the skills list. */
  listed: z.object({ skill: z.string().trim().min(1), category: z.string().trim().min(1) }).nullable(),
});

export const editSchema = z.object({
  /** The profile text this edit replaces. If the profile changes, the edit no longer applies. */
  original: z.string(),
  text: z.string().trim().min(1, "Write something, or hide this line instead.").max(1000),
  /** The user has confirmed that new claims in this exact text are true. */
  isConfirmed: z.boolean(),
});

/** Everything the user decided for one application. The profile itself is never changed. */
export const tailoringSchema = z.object({
  /** By requirement ID. */
  answers: z.record(z.string(), skillAnswerSchema).default({}),
  /** By line ID: a bullet's ID, or "summary". */
  hidden: z.array(z.string()).default([]),
  edits: z.record(z.string(), editSchema).default({}),
  /** Rewrites pasted from an AI chat, waiting for the user to accept or dismiss them. */
  suggestions: z.record(z.string(), z.string()).default({}),
  /** Suggested texts the user turned down. */
  dismissed: z.array(z.string()).default([]),
});

export type SkillAnswer = z.infer<typeof skillAnswerSchema>;
export type Edit = z.infer<typeof editSchema>;
export type Tailoring = z.infer<typeof tailoringSchema>;

export const emptyTailoring: Tailoring = tailoringSchema.parse({});
