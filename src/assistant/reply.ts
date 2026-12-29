import { z } from "zod";
import { verifyRequirements } from "../matching/extractRequirements.ts";
import { matchRequirements } from "../matching/matchRequirements.ts";
import type { Analysis } from "../matching/types.ts";
import type { Profile } from "../profile/schema.ts";
import { listLines } from "../tailoring/lines.ts";
import { readJson, ReplyError } from "./readJson.ts";

export const AI_CHAT_NAME = "AI chat";

// Chatbots often leave out empty fields, so only the essentials are required.
const replySchema = z.object({
  requirements: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(200),
        anyOf: z.array(z.string().trim().min(1)).nullish().transform((names) => names ?? []),
        importance: z.enum(["required", "preferred"]).catch("required"),
        qualifier: z.string().trim().nullish().transform((text) => text || null),
        quote: z.string(),
        factId: z.string().nullish(),
        reason: z.string().nullish(),
      }),
    )
    .default([]),
  rewrites: z.array(z.object({ lineId: z.string(), text: z.string().trim().min(1).max(1000) })).default([]),
});

export interface ImportedReply {
  /** Null if the reply had no usable requirements, so the existing ones should stay. */
  analysis: Analysis | null;
  /** New wording by line ID. */
  suggestions: Record<string, string>;
}

/** Checks a pasted reply. Nothing in it is trusted: code still decides what counts as matched. */
export async function importReply(
  reply: string,
  jobDescription: string,
  profile: Profile,
): Promise<ImportedReply> {
  const parsed = replySchema.safeParse(readJson(reply));
  if (!parsed.success) {
    throw new ReplyError("This JSON isn’t in the expected format. Use the prompt above and paste the full reply.");
  }

  const { verified, unverifiedCount } = verifyRequirements(parsed.data.requirements, jobDescription);
  const matches = await matchRequirements(
    verified.map(({ requirement }) => requirement),
    profile,
    async () =>
      verified.flatMap(({ requirement, source: { factId, reason } }) =>
        factId ? [{ requirementId: requirement.id, factId, reason: reason || "Suggested by the AI chat." }] : [],
      ),
  );

  const originals = new Map(listLines(profile).map(({ id, text }) => [id, text]));
  const suggestions = Object.fromEntries(
    parsed.data.rewrites
      .filter(({ lineId, text }) => originals.has(lineId) && originals.get(lineId) !== text)
      .map(({ lineId, text }) => [lineId, text]),
  );

  if (matches.length === 0 && Object.keys(suggestions).length === 0) {
    throw new ReplyError("Nothing in this reply matches this job or your profile. Check that it’s for this application.");
  }
  return {
    analysis: matches.length > 0 ? { provider: AI_CHAT_NAME, matches, unverifiedCount } : null,
    suggestions,
  };
}
