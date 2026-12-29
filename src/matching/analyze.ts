import type { LlmClient } from "../llm/client.ts";
import type { Profile } from "../profile/schema.ts";
import { extractRequirements } from "./extractRequirements.ts";
import { matchRequirements, suggestWith } from "./matchRequirements.ts";
import type { Analysis } from "./types.ts";

export interface JobAnalysis {
  jobTitle: string | null;
  company: string | null;
  analysis: Analysis;
}

export async function analyzeJob(
  jobDescription: string,
  profile: Profile,
  llm: LlmClient,
): Promise<JobAnalysis> {
  const { jobTitle, company, requirements, unverifiedCount } = await extractRequirements(
    jobDescription,
    llm,
  );
  const matches = await matchRequirements(requirements, profile, suggestWith(llm));
  return { jobTitle, company, analysis: { provider: llm.name, matches, unverifiedCount } };
}

/** Matches again after a profile change, reusing the requirements already found. */
export async function rematch(
  analysis: Analysis,
  profile: Profile,
  llm: LlmClient,
): Promise<Analysis> {
  return { ...analysis, matches: await matchRequirements(analysis.matches, profile, suggestWith(llm)) };
}
