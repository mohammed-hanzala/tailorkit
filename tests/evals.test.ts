import { expect, test } from "vitest";
import { loadCases, type Label } from "../evals/cases.ts";
import { scoreCase, summarize } from "../evals/score.ts";
import { collectFacts } from "../src/matching/facts.ts";
import { findQuote } from "../src/matching/quotes.ts";
import { isSameSkill, mentionsSkill } from "../src/matching/skillNames.ts";
import { offlineClient } from "../src/llm/offline.ts";
import { analyzeJob } from "../src/matching/analyze.ts";
import type { Match } from "../src/matching/types.ts";

const cases = await loadCases();

test("there are 34 cases", () => {
  expect(cases).toHaveLength(34);
});

// Catches labelling slips by checking each label against what the profile says.
test.each(cases)("labels are consistent: $name", ({ jobDescription, profile, labels }) => {
  const facts = collectFacts(profile);
  for (const { names, quote, status } of labels) {
    expect(findQuote(jobDescription, quote), `quote: ${quote}`).toBeDefined();
    const isListed = names.some((name) =>
      facts.some((fact) => fact.isSkill && isSameSkill(name, fact.text)),
    );
    const isMentioned = names.some((name) => facts.some((fact) => mentionsSkill(fact.text, name)));
    if (status === "matched") expect(isListed, `should be listed: ${names[0]}`).toBe(true);
    if (status === "missing") expect(isMentioned, `shouldn't be mentioned: ${names[0]}`).toBe(false);
  }
});

const label = (name: string, status: Label["status"], quote = name): Label => ({
  names: [name],
  status,
  importance: "required",
  quote,
});

const match = (name: string, status: Match["status"], quote = name): Match => ({
  id: name,
  label: name,
  anyOf: [name],
  importance: "required",
  qualifier: null,
  quote,
  status,
  evidence: null,
  note: null,
});

test("perfect results score full marks", () => {
  const score = scoreCase([label("Go", "matched")], [match("Golang", "matched", "Go")]);
  expect(summarize([score])).toEqual({
    found: { count: 1, total: 1 },
    genuine: { count: 1, total: 1 },
    correctStatus: { count: 1, total: 1 },
    correctImportance: { count: 1, total: 1 },
    falselyMatched: { count: 0, total: 1 },
  });
});

test("skills that share a quote are paired by name, in any order", () => {
  const quote = "Docker and Kubernetes";
  const score = scoreCase(
    [label("Docker", "matched", quote), label("Kubernetes", "missing", quote)],
    [match("Kubernetes", "missing", quote), match("Docker", "matched", quote)],
  );
  expect(score.pairs.map(({ label, match }) => [label.names[0], match.label])).toEqual([
    ["Docker", "Docker"],
    ["Kubernetes", "Kubernetes"],
  ]);
});

test("unexpected wording is paired by quote", () => {
  const quote = "explain ideas clearly";
  const score = scoreCase([label("Communication", "missing", quote)], [match("Clarity", "missing", quote)]);
  expect(score.pairs).toHaveLength(1);
});

test("missed, invented and wrongly matched requirements are counted", () => {
  const score = scoreCase(
    [label("Go", "matched"), label("Java", "missing")],
    [match("Java", "matched"), match("Haskell", "matched")],
  );
  expect(score.missed).toMatchObject([{ names: ["Go"] }]);
  expect(score.extra).toMatchObject([{ label: "Haskell" }]);
  expect(summarize([score]).falselyMatched).toEqual({ count: 2, total: 2 });
});

test("ignored labels don't count either way", () => {
  const labels = [label("DNS", "ignore")];
  const nothing = { pairs: [], missed: [], extra: [] };
  expect(scoreCase(labels, [])).toEqual(nothing);
  expect(scoreCase(labels, [match("DNS", "missing")])).toEqual(nothing);
});

test("a repeat is harmless only if it agrees with the first result", () => {
  const labels: Label[] = [{ ...label("Go", "matched", "Go or Java"), names: ["Go", "Java"] }];
  const go = match("Go", "matched", "Go or Java");
  expect(scoreCase(labels, [go, { ...go, id: "again" }]).extra).toEqual([]);
  expect(scoreCase(labels, [go, match("Java", "missing", "Go or Java")]).extra).toHaveLength(1);
});

// The rules were tuned on these jobs, so this guards against getting worse; it doesn't predict real accuracy.
test("offline matching stays accurate on the labelled jobs", async () => {
  const scores = await Promise.all(
    cases.map(async ({ jobDescription, profile, labels }) =>
      scoreCase(labels, (await analyzeJob(jobDescription, profile, offlineClient)).analysis.matches),
    ),
  );
  const { found, genuine, correctStatus, falselyMatched } = summarize(scores);
  expect(found.count / found.total).toBeGreaterThan(0.95);
  expect(genuine.count / genuine.total).toBeGreaterThan(0.95);
  expect(correctStatus.count / correctStatus.total).toBeGreaterThan(0.95);
  expect(falselyMatched.count).toBe(0);
});
