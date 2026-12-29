import { z } from "zod";

export const MATCH_STATUSES = ["matched", "likely", "missing"] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

/** Something the job description asks for. */
export const requirementSchema = z.object({
  id: z.string(),
  label: z.string(),
  /** Any one of these satisfies the requirement, as in "AWS or GCP". */
  anyOf: z.array(z.string()),
  importance: z.enum(["required", "preferred"]),
  /** A condition beyond having the skill, such as "3+ years". */
  qualifier: z.string().nullable(),
  /** Copied from the job description itself, never from the model's output. */
  quote: z.string(),
});

export const matchSchema = requirementSchema.extend({
  status: z.enum(MATCH_STATUSES),
  /** The profile fact behind a "matched" or "likely" result. */
  evidence: z.object({ source: z.string(), text: z.string() }).nullable(),
  note: z.string().nullable(),
});

export const analysisSchema = z.object({
  provider: z.string(),
  matches: z.array(matchSchema),
  /** Requirements dropped because their quote isn't in the job description. */
  unverifiedCount: z.number(),
});

export type Requirement = z.infer<typeof requirementSchema>;
export type Match = z.infer<typeof matchSchema>;
export type Evidence = NonNullable<Match["evidence"]>;
export type Analysis = z.infer<typeof analysisSchema>;
