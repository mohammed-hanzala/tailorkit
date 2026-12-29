import type { extractionSchema } from "../matching/extractRequirements.ts";
import type { suggestionSchema } from "../matching/matchRequirements.ts";
import { extractOffline } from "../offline/extract.ts";
import { suggestOffline } from "../offline/suggest.ts";
import type { z } from "zod";
import type { LlmClient, LlmTask } from "./client.ts";

type MatchInput = { requirements: Parameters<typeof suggestOffline>[0]; facts: Parameters<typeof suggestOffline>[1] };

const TASKS: Record<LlmTask, (input: never) => unknown> = {
  "extract-requirements": ({ jobDescription }: { jobDescription: string }): z.output<typeof extractionSchema> => ({
    jobTitle: null,
    company: null,
    requirements: extractOffline(jobDescription),
  }),
  "match-requirements": ({ requirements, facts }: MatchInput): z.output<typeof suggestionSchema> => ({
    suggestions: suggestOffline(requirements, facts),
  }),
};

export const OFFLINE_NAME = "offline";

/** Does the language model's jobs with fixed rules: free, private and instant. The default. */
export const offlineClient: LlmClient = {
  name: OFFLINE_NAME,
  async generateJson({ task, input, schema }) {
    return schema.parse(TASKS[task](input as never));
  },
};
