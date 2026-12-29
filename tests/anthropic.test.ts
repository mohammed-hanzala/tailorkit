import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { createAnthropicClient } from "../src/llm/anthropic.ts";

/** A stand-in for the Claude API, so these tests need no key, network or money. */
let server: Server;
let replies: { status?: number; body: object }[];
let received: Record<string, any>[];

beforeAll(async () => {
  server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    received.push(JSON.parse(body));
    const reply = replies.shift()!;
    response.writeHead(reply.status ?? 200, {
      "content-type": "application/json",
      "x-should-retry": "false",
    });
    response.end(JSON.stringify(reply.body));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.stubEnv("ANTHROPIC_BASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
});

afterAll(() => {
  vi.unstubAllEnvs();
  server.close();
});

beforeEach(() => {
  replies = [];
  received = [];
});

const message = (stop_reason: string, text?: string) => ({
  body: {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "test",
    content: text === undefined ? [] : [{ type: "text", text }],
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  },
});

const ask = (options?: Parameters<typeof createAnthropicClient>[0]) =>
  createAnthropicClient(options).generateJson({
    task: "extract-requirements",
    instructions: "Do the task.",
    input: { jobDescription: "Text" },
    schema: z.object({ answer: z.string() }),
  });

test("sends the instructions, data and schema, and returns checked JSON", async () => {
  replies = [message("end_turn", '{"answer":"yes"}')];
  expect(await ask()).toEqual({ answer: "yes" });
  expect(received[0]).toMatchObject({
    model: "claude-opus-5-6",
    system: "Do the task.",
    messages: [{ role: "user", content: '{"jobDescription":"Text"}' }],
    output_config: { format: { type: "json_schema" } },
    fallbacks: "default",
  });
});

test("uses the chosen model, without a fallback on Haiku", async () => {
  replies = [message("end_turn", '{"answer":"yes"}'), message("end_turn", '{"answer":"yes"}')];
  await ask({ model: "claude-sonnet-5-6" });
  await ask({ model: "claude-haiku-5-5" });
  expect(received[0]).toMatchObject({ model: "claude-sonnet-5-6", fallbacks: "default" });
  expect(received[1]).toMatchObject({ model: "claude-haiku-5-5" });
  expect(received[1]).not.toHaveProperty("fallbacks");
});

test("reports token use for every reply, including rejected ones", async () => {
  replies = [message("schema_enforcement_failed"), message("end_turn", '{"answer":"ok"}')];
  const onUsage = vi.fn();
  await ask({ onUsage });
  expect(onUsage.mock.calls).toEqual([[{ input: 1, output: 1 }], [{ input: 1, output: 1 }]]);
});

test("tries once more when the reply didn't fit the schema", async () => {
  replies = [message("schema_enforcement_failed"), message("end_turn", '{"answer":"ok"}')];
  expect(await ask()).toEqual({ answer: "ok" });
  expect(received).toHaveLength(2);
});

test.each([
  ["a refusal", message("refusal"), "refused"],
  ["a reply that was cut off", message("max_tokens", '{"answer":"y'), "failed"],
  ["JSON of the wrong shape", message("end_turn", '{"other":1}'), "failed"],
  ["bad credentials", { status: 401, body: {} }, "auth"],
  ["an unknown model", { status: 404, body: {} }, "model"],
  ["rate limiting", { status: 429, body: {} }, "busy"],
  ["a server error", { status: 500, body: {} }, "failed"],
])("reports %s", async (_name, reply, kind) => {
  replies = [reply];
  await expect(ask()).rejects.toMatchObject({ name: "LlmError", kind });
});

test("reports missing credentials without sending anything", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", undefined);
  vi.stubEnv("ANTHROPIC_CONFIG_DIR", "output/no-such-folder");
  await expect(ask()).rejects.toMatchObject({ kind: "auth" });
  expect(received).toHaveLength(0);
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
});
