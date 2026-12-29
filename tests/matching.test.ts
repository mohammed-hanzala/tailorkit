import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, test } from "vitest";
import type { LlmClient } from "../src/llm/client.ts";
import { offlineClient } from "../src/llm/offline.ts";
import { analyzeJob, rematch } from "../src/matching/analyze.ts";
import { collectFacts } from "../src/matching/facts.ts";
import { findQuote } from "../src/matching/quotes.ts";
import { isSameSkill, mentionsSkill } from "../src/matching/skillNames.ts";
import { emptyProfile, resumeToProfile, type Profile } from "../src/profile/schema.ts";
import { resumeSchema } from "../src/resume/schema.ts";

let profile: Profile;

beforeAll(async () => {
  const resume = JSON.parse(await readFile("samples/resume.json", "utf8"));
  profile = resumeToProfile(resumeSchema.parse(resume));
});

/** A model that gives fixed replies and records what it was sent. */
function fakeLlm(requirements: object[], suggestions: object[] = []) {
  const inputs: unknown[] = [];
  const llm: LlmClient = {
    name: "fake",
    async generateJson({ task, input, schema }) {
      inputs.push(input);
      return schema.parse(
        task === "extract-requirements"
          ? { jobTitle: "Engineer", company: null, requirements }
          : { suggestions },
      );
    },
  };
  return { llm, inputs };
}

const requirement = (skill: string, quote: string, extra: object = {}) => ({
  label: skill,
  anyOf: [skill],
  importance: "required",
  qualifier: null,
  quote,
  ...extra,
});

describe("skill names", () => {
  test.each([
    ["Postgres", "PostgreSQL"],
    ["golang", "Go"],
    ["NodeJS", "Node.js"],
    ["k8s", "Kubernetes"],
  ])("%s is the same skill as %s", (a, b) => expect(isSameSkill(a, b)).toBe(true));

  test.each([
    ["Java", "JavaScript"],
    ["C", "C++"],
    ["C#", "C"],
  ])("%s is not the same skill as %s", (a, b) => expect(isSameSkill(a, b)).toBe(false));

  test.each([
    ["Built with Go.", "Go", true],
    ["Uses Node.js daily", "Node.js", true],
    ["Wrote JavaScript", "Java", false],
    ["Wrote C++ code", "C", false],
    ["Ready to go and react quickly", "Go", false],
    ["Ready to go and react quickly", "React", false],
    ["Managed Google accounts", "Go", false],
  ])("%j mentions %s: %s", (text, skill, expected) =>
    expect(mentionsSkill(text, skill)).toBe(expected),
  );
});

describe("quotes", () => {
  test("returns the source's own wording", () => {
    const source = "You’ll need 3–5 years\n  of Go (or similar).";
    expect(findQuote(source, `You'll need 3-5 years of Go (or similar).`)).toBe(
      "You’ll need 3–5 years of Go (or similar).",
    );
  });

  test.each(["5 years of Rust", "Go", ""])("doesn't find %j", (quote) =>
    expect(findQuote("3 years of Google Cloud", quote)).toBeUndefined(),
  );
});

describe("three-state matching", () => {
  const JD = "Needs Go, React, Kubernetes, incident planning, and 3+ years of Python.";

  test("sorts requirements and keeps their quotes", async () => {
    const reactFact = collectFacts(profile).find(({ text }) => text === "Vue.js")!;
    const { llm } = fakeLlm(
      [
        requirement("Golang", "Go"),
        requirement("React", "React"),
        requirement("Kubernetes", "Kubernetes"),
        requirement("Python", "3+ years of Python", { qualifier: "3+ years" }),
      ],
      [{ requirementId: "r2", factId: reactFact.id, reason: "Both are UI frameworks." }],
    );
    const { analysis } = await analyzeJob(JD, profile, llm);

    expect(analysis.matches.map(({ label, status, quote }) => [label, status, quote])).toEqual([
      ["Golang", "matched", "Go"],
      ["React", "likely", "React"],
      ["Kubernetes", "missing", "Kubernetes"],
      // Listed in the profile, but nothing there proves the number of years.
      ["Python", "likely", "3+ years of Python"],
    ]);
    expect(analysis.matches[0]!.evidence).toEqual({ source: "Skills: Languages", text: "Go" });
  });

  test("drops requirements whose quote isn't in the job description", async () => {
    const { llm } = fakeLlm([requirement("Go", "Go"), requirement("Rust", "expert in Rust")]);
    const { analysis } = await analyzeJob(JD, profile, llm);

    expect(analysis.matches.map(({ label }) => label)).toEqual(["Go"]);
    expect(analysis.unverifiedCount).toBe(1);
  });

  test("ignores suggestions that point at facts that don't exist", async () => {
    const { llm } = fakeLlm(
      [requirement("Kubernetes", "Kubernetes")],
      [{ requirementId: "r1", factId: "f999", reason: "Made up." }],
    );
    const { analysis } = await analyzeJob(JD, profile, llm);
    expect(analysis.matches[0]).toMatchObject({ status: "missing", evidence: null });
  });

  test("skills only mentioned in a sentence need confirming", async () => {
    const mentioned: Profile = {
      ...emptyProfile,
      name: "Ada",
      achievements: [{ id: "a", text: "Gave a talk on Kubernetes." }],
    };
    const { llm } = fakeLlm([requirement("K8s", "Kubernetes")]);
    const { analysis } = await analyzeJob(JD, mentioned, llm);
    expect(analysis.matches[0]!.status).toBe("likely");
  });

  test("never sends the name or contact details to the model", async () => {
    const { llm, inputs } = fakeLlm([requirement("Kubernetes", "Kubernetes")]);
    await analyzeJob(JD, profile, llm);

    const sent = JSON.stringify(inputs);
    expect(inputs).toHaveLength(2);
    expect(sent).toContain("Vue.js");
    for (const { text } of [{ text: profile.name }, ...profile.contacts]) {
      expect(sent).not.toContain(text);
    }
  });

  test("matches again after the profile changes", async () => {
    const { llm } = fakeLlm([requirement("Kubernetes", "Kubernetes")]);
    const { analysis } = await analyzeJob(JD, profile, llm);
    const updated = {
      ...profile,
      skills: [...profile.skills, { id: "new", category: "Cloud", skills: ["K8s"] }],
    };
    expect((await rematch(analysis, updated, llm)).matches[0]!.status).toBe("matched");
  });
});

test("the offline rules handle the sample job", async () => {
  const jobDescription = await readFile("samples/job-description.txt", "utf8");
  const { analysis } = await analyzeJob(jobDescription, profile, offlineClient);
  const byStatus = (status: string) =>
    analysis.matches.filter((match) => match.status === status).map(({ label }) => label);

  expect(byStatus("matched")).toEqual(["PostgreSQL", "Docker", "Terraform"]);
  expect(byStatus("likely")).toEqual(["Go or Python", "JavaScript", "Node.js"]);
  expect(byStatus("missing")).toEqual(["Kubernetes", "Communication", "Kafka"]);
  expect(analysis.unverifiedCount).toBe(0);
});
