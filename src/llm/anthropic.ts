import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { LlmError, type JsonRequest, type LlmClient } from "./client.ts";

const DEFAULT_MODEL = "claude-opus-5-6";
const MAX_ATTEMPTS = 2;

export interface TokenUsage {
  input: number;
  /** Includes the model's thinking. */
  output: number;
}

interface Options {
  model?: string;
  /** Called after every reply, including ones that are then rejected, since those are billed too. */
  onUsage?: (usage: TokenUsage) => void;
}

/**
 * If a safety filter wrongly declines a request, retry it on another Claude model.
 * Haiku models have no fallback.
 */
const fallbackSettings = (model: string) =>
  model.startsWith("claude-haiku")
    ? {}
    : { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const };

export function createAnthropicClient({ model = DEFAULT_MODEL, onUsage }: Options = {}): LlmClient {
  // Finds credentials itself: ANTHROPIC_API_KEY, or an `ant auth login` session.
  const anthropic = new Anthropic();

  async function request<Schema extends z.ZodType>({
    instructions,
    input,
    schema,
  }: JsonRequest<Schema>) {
    try {
      return await anthropic.beta.messages.parse({
        model,
        max_tokens: 16_000,
        system: instructions,
        messages: [{ role: "user", content: JSON.stringify(input) }],
        output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
        ...fallbackSettings(model),
      });
    } catch (error) {
      throw toLlmError(error);
    }
  }

  return {
    name: model,
    async generateJson(jsonRequest) {
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        const response = await request(jsonRequest);
        onUsage?.({ input: response.usage.input_tokens, output: response.usage.output_tokens });
        if (response.stop_reason === "refusal") throw new LlmError("refused");
        if (response.stop_reason === "end_turn" && response.parsed_output !== null) {
          return response.parsed_output;
        }
        // Resending can succeed when the reply didn't fit the schema, but not when it was too long.
        if (response.stop_reason !== "schema_enforcement_failed") break;
      }
      throw new LlmError("failed");
    },
  };
}

function toLlmError(error: unknown): LlmError {
  if (
    error instanceof Anthropic.CredentialsError ||
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  ) {
    return new LlmError("auth", error);
  }
  if (error instanceof Anthropic.NotFoundError) return new LlmError("model", error);
  if (error instanceof Anthropic.RateLimitError) return new LlmError("busy", error);
  if (error instanceof Anthropic.APIConnectionError) return new LlmError("unreachable", error);
  return new LlmError("failed", error);
}
