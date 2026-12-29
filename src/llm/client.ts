import type { z } from "zod";

/** Every kind of request the app makes. Lets a provider log, tune or fake each one separately. */
export type LlmTask = "extract-requirements" | "match-requirements";

export interface JsonRequest<Schema extends z.ZodType> {
  task: LlmTask;
  /** Trusted instructions, written by the app. */
  instructions: string;
  /** Data to work on. May contain untrusted text, such as a job description. */
  input: unknown;
  schema: Schema;
}

/** The only way the app talks to a language model. Replies are always schema-checked JSON. */
export interface LlmClient {
  /** Shown to the user and stored with results. */
  readonly name: string;
  generateJson<Schema extends z.ZodType>(request: JsonRequest<Schema>): Promise<z.output<Schema>>;
}

const MESSAGES = {
  auth: "The AI service credentials are missing or were rejected. See “Connecting Claude” in the README.",
  model: "The AI model wasn't found. Check LLM_MODEL in .env.local.",
  busy: "The AI service is busy. Wait a minute and try again.",
  unreachable: "Couldn't reach the AI service. Check your connection and try again.",
  refused: "The AI service declined to process this text.",
  failed: "The AI service couldn't complete the request. Try again.",
} as const;

/** A failure whose message is safe to show to the user. The original error is in `cause`. */
export class LlmError extends Error {
  constructor(
    readonly kind: keyof typeof MESSAGES,
    cause?: unknown,
  ) {
    super(MESSAGES[kind], { cause });
    this.name = "LlmError";
  }
}
