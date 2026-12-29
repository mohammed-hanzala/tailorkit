import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { LlmError } from "../src/llm/client.ts";
import { getLlmClient } from "../src/llm/index.ts";
import { analyzeJob } from "../src/matching/analyze.ts";
import { MATCH_STATUSES } from "../src/matching/types.ts";
import { loadCases, type EvalCase } from "./cases.ts";
import { scoreCase, summarize, type CaseScore, type Ratio } from "./score.ts";

const CASES_AT_ONCE = 4;
const RESULTS_FOLDER = "output/evals";

/** US dollars per million tokens. Check https://platform.claude.com/docs/en/models/overview */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-6": { input: 4, output: 20 },
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};

interface CaseResult extends CaseScore {
  name: string;
  /** Requirements dropped because the model's quote wasn't in the job description. */
  unverifiedCount: number;
}

const { values: options } = parseArgs({
  options: {
    model: { type: "string", short: "m" },
    case: { type: "string", short: "c" },
  },
});

// Next.js loads this file for the app, but scripts have to do it themselves.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

if (options.model) {
  process.env.LLM_PROVIDER = "anthropic";
  process.env.LLM_MODEL = options.model;
}

const cases = (await loadCases()).filter(({ name }) => name.includes(options.case ?? ""));
if (cases.length === 0) throw new Error(`No case name contains "${options.case}".`);

const usage = { input: 0, output: 0 };
const llm = getLlmClient({
  onUsage: ({ input, output }) => {
    usage.input += input;
    usage.output += output;
  },
});

console.log(`Scoring ${cases.length} job descriptions with ${llm.name}...\n`);
const startedAt = Date.now();
const { results, failures } = await runAll(cases);
const seconds = Math.round((Date.now() - startedAt) / 1000);

results.forEach(printMistakes);
printSummary(results);
console.log(`\nTime: ${seconds}s${describeUsage()}`);
if (results.length > 0) await saveResults(results);

if (failures.length > 0) {
  console.error(`\n${failures.length} not scored, so the totals above leave them out:`);
  failures.forEach((failure) => console.error(`  ${failure}`));
  process.exitCode = 1;
}

async function runAll(queue: EvalCase[]) {
  const results: CaseResult[] = [];
  const failures: string[] = [];
  const waiting = [...queue];

  const work = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      try {
        const { analysis } = await analyzeJob(next.jobDescription, next.profile, llm);
        results.push({
          name: next.name,
          unverifiedCount: analysis.unverifiedCount,
          ...scoreCase(next.labels, analysis.matches),
        });
      } catch (error) {
        if (!(error instanceof LlmError)) throw error;
        failures.push(`${next.name}: ${error.message}`);
        // Every other case would fail in the same way.
        if (error.kind === "auth" || error.kind === "model") waiting.length = 0;
      }
    }
  };
  await Promise.all(Array.from({ length: CASES_AT_ONCE }, work));
  return { results: results.sort((a, b) => a.name.localeCompare(b.name)), failures };
}

function printMistakes({ name, pairs, missed, extra, unverifiedCount }: CaseResult) {
  const mistakes = [
    ...missed.map(({ names, status }) => `not found: ${names[0]} (${status})`),
    ...extra.map(({ label, status, quote }) => `extra: ${label} (${status}), from "${quote}"`),
    ...pairs
      .filter(({ label, match }) => label.status !== match.status)
      .map(({ label, match }) => `${label.names[0]}: expected ${label.status}, got ${match.status}`),
    ...pairs
      .filter(({ label, match }) => label.importance !== "any" && label.importance !== match.importance)
      .map(({ label, match }) => `${label.names[0]}: expected ${label.importance}, got ${match.importance}`),
    ...(unverifiedCount > 0 ? [`dropped for an inexact quote: ${unverifiedCount}`] : []),
  ];
  console.log(`${mistakes.length === 0 ? "ok  " : "    "}${name}`);
  mistakes.forEach((mistake) => console.log(`      - ${mistake}`));
}

function printSummary(results: CaseResult[]) {
  const summary = summarize(results);
  const rows: [string, Ratio][] = [
    ["Requirements found", summary.found],
    ["Reported ones that are genuine", summary.genuine],
    ["Correct state", summary.correctStatus],
    ["Correct required / nice to have", summary.correctImportance],
    ["Wrongly marked Matched (aim for 0)", summary.falselyMatched],
  ];
  console.log();
  for (const [title, { count, total }] of rows) {
    const percent = total === 0 ? "n/a" : `${Math.round((count / total) * 100)}%`;
    console.log(`${title.padEnd(36)}${percent.padStart(5)}  ${count}/${total}`);
  }

  console.log(`\n${"Expected".padEnd(12)}${["matched", "likely", "missing", "not found"].map((h) => h.padStart(11)).join("")}`);
  const pairs = results.flatMap((result) => result.pairs);
  const missed = results.flatMap((result) => result.missed);
  for (const expected of MATCH_STATUSES) {
    const counts = [
      ...MATCH_STATUSES.map(
        (got) => pairs.filter(({ label, match }) => label.status === expected && match.status === got).length,
      ),
      missed.filter(({ status }) => status === expected).length,
    ];
    console.log(expected.padEnd(12) + counts.map((count) => String(count).padStart(11)).join(""));
  }
}

function describeUsage(): string {
  if (usage.output === 0) return "";
  const price = PRICES[llm.name];
  const cost = price && (usage.input * price.input + usage.output * price.output) / 1_000_000;
  const tokens = `${usage.input.toLocaleString("en")} tokens in, ${usage.output.toLocaleString("en")} out`;
  return ` | ${tokens}${cost === undefined ? "" : ` | about $${cost.toFixed(cost < 0.1 ? 4 : 2)}`}`;
}

async function saveResults(results: CaseResult[]) {
  await mkdir(RESULTS_FOLDER, { recursive: true });
  const time = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
  const file = `${RESULTS_FOLDER}/${time}-${llm.name}.json`;
  const report = { model: llm.name, seconds, usage, summary: summarize(results), failures, results };
  await writeFile(file, JSON.stringify(report, null, 2));
  console.log(`Details: ${file}`);
}
