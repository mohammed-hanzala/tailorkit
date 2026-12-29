import { createAnthropicClient, type TokenUsage } from "./anthropic.ts";
import type { LlmClient } from "./client.ts";
import { offlineClient } from "./offline.ts";

interface Options {
  onUsage?: (usage: TokenUsage) => void;
}

/** Chooses the provider. To add one, implement `LlmClient` and list it here. */
const PROVIDERS: Record<string, (options: Options) => LlmClient> = {
  anthropic: ({ onUsage }) =>
    createAnthropicClient({ model: process.env.LLM_MODEL || undefined, onUsage }),
  offline: () => offlineClient,
};

export function getLlmClient(options: Options = {}): LlmClient {
  // Paid providers must be chosen on purpose, even when an API key happens to be set.
  const provider = process.env.LLM_PROVIDER || "offline";
  const create = PROVIDERS[provider];
  if (!create) {
    throw new Error(`Unknown LLM_PROVIDER "${provider}". Use: ${Object.keys(PROVIDERS).join(", ")}`);
  }
  return create(options);
}
