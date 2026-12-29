import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, test } from "vitest";
import { buildPrompt } from "../src/assistant/prompt.ts";
import { ReplyError } from "../src/assistant/readJson.ts";
import { importReply } from "../src/assistant/reply.ts";
import { offlineClient } from "../src/llm/offline.ts";
import { analyzeJob } from "../src/matching/analyze.ts";
import type { Match } from "../src/matching/types.ts";
import { addSkill } from "../src/profile/addSkill.ts";
import { findExampleFacts } from "../src/profile/example.ts";
import { emptyProfile, hasContent, resumeToProfile, type Profile } from "../src/profile/schema.ts";
import { resumeSchema } from "../src/resume/schema.ts";
import { buildResume, suggestCategory } from "../src/tailoring/buildResume.ts";
import { diffWords } from "../src/tailoring/diff.ts";
import { checkEdit } from "../src/tailoring/factCheck.ts";
import { fitToPage, oldestExtrasFirst } from "../src/tailoring/fitting.ts";
import type { Line } from "../src/tailoring/lines.ts";
import { needsConfirming, reviewLines } from "../src/tailoring/review.ts";
import { emptyTailoring, type Tailoring } from "../src/tailoring/types.ts";
import { suggestWording } from "../src/tailoring/wording.ts";

let profile: Profile;
let job: string;
let matches: Match[];

beforeAll(async () => {
  profile = resumeToProfile(resumeSchema.parse(JSON.parse(await readFile("samples/resume.json", "utf8"))));
  job = await readFile("samples/job-description.txt", "utf8");
  matches = (await analyzeJob(job, profile, offlineClient)).analysis.matches;
});

const review = (tailoring: Partial<Tailoring> = {}) =>
  reviewLines(profile, { ...emptyTailoring, ...tailoring }, matches, job);
const build = (tailoring: Partial<Tailoring> = {}) =>
  buildResume(profile, review(tailoring), matches, { ...emptyTailoring, ...tailoring });
const idOf = (label: string) => matches.find((match) => match.label === label)!.id;

describe("fact checks", () => {
  const line: Line = {
    id: "a",
    section: "Projects",
    entry: "Trip Planner",
    context: "Trip Planner, Go, Redis",
    text: "Built an API that 40 users relied on.",
  };
  const confirmations = (text: string) =>
    checkEdit(line, text).filter(({ level }) => level === "confirm").map(({ message }) => message.split(":")[0]);

  test.each([
    ["Built a reliable API that 40 users relied on.", []],
    ["Built an API in Go that 40 users relied on.", []],
    ["Built an API that 400 users relied on.", ["New number"]],
    ["Built an API that hundreds of users relied on.", ["New number"]],
    ["Built a Kubernetes API that 40 users relied on.", ["New skill"]],
    ["Led an API project that 40 users relied on.", ["Bigger role"]],
    ["Built an API that 40 users relied on, reducing delays.", ["New result"]],
    ["Built an API that 40 users at Contoso relied on.", ["New name"]],
    [
      "Built an API that 40 users relied on and kept careful notes so later changes were easy to follow.",
      ["A lot of new wording. Is all of it true?"],
    ],
  ])("%s", (text, expected) => expect(confirmations(text)).toEqual(expected));

  test("points out lost numbers without blocking", () => {
    expect(checkEdit(line, "Built an API that people relied on.")).toMatchObject([{ level: "note" }]);
  });
});

test("the diff can rebuild both texts", () => {
  const before = "Built a small tool for the team";
  const after = "Built a reliable tool for the whole team";
  const parts = diffWords(before, after);
  const join = (skip: string) => parts.filter(({ kind }) => kind !== skip).map(({ text }) => text).join(" ");
  expect(join("added")).toBe(before);
  expect(join("removed")).toBe(after);
  expect(parts.filter(({ kind }) => kind === "added").map(({ text }) => text)).toEqual(["reliable", "whole"]);
});

describe("wording suggestions", () => {
  test.each([
    ["Responsible for testing releases in order to catch bugs.", "Tested releases to catch bugs."],
    ["Successfully built a site.", "Built a site."],
    ["Built a site.", undefined],
    ["Responsible for the website.", undefined],
  ])("%s", (before, after) => expect(suggestWording(before, [])).toBe(after));

  test("uses the job's name for a skill", () => {
    const match = { anyOf: ["Kubernetes"], quote: "Kubernetes in production" } as Match;
    expect(suggestWording("Ran jobs on K8s.", [match])).toBe("Ran jobs on Kubernetes.");
  });

  test("never make new claims", () => {
    for (const { suggestion } of review()) {
      expect(suggestion?.concerns.filter(({ level }) => level === "confirm") ?? []).toEqual([]);
    }
  });
});

describe("building the resume", () => {
  test("without decisions, keeps every line and skill", () => {
    const resume = build();
    const texts = (value: unknown) => JSON.stringify(value).match(/"text":"[^"]*"/g)!.sort();
    expect(texts(resume)).toEqual(texts({ ...profile, contacts: resume.contacts }));
    expect(resume.skills.flatMap(({ skills }) => skills).sort()).toEqual(
      profile.skills.flatMap(({ skills }) => skills).sort(),
    );
    expect(() => resumeSchema.parse(resume)).not.toThrow();
  });

  test("puts skills the job asks for first", () => {
    expect(build().skills.find(({ category }) => category === "Languages")!.skills[0]).toBe("Go");
    expect(build().skills.find(({ category }) => category === "Databases")!.skills[0]).toBe("PostgreSQL");
  });

  test("adds a skill only after the user confirms it", () => {
    const listed = { skill: "Kubernetes", category: "Cloud" };
    const cloud = (have: boolean) =>
      build({ answers: { [idOf("Kubernetes")]: { have, listed } } }).skills.find(({ category }) => category === "Cloud")!.skills;
    expect(cloud(true)).toContain("Kubernetes");
    expect(cloud(false)).not.toContain("Kubernetes");
    expect(JSON.stringify(build())).not.toContain("Kubernetes");
  });

  test("suggests the user's own category for a new skill", () => {
    expect(suggestCategory("Kubernetes", profile.skills)).toBe("Cloud");
    expect(suggestCategory("Figma", profile.skills)).toBe("Design");
    expect(suggestCategory("Communication", profile.skills)).toBeNull();
    expect(suggestCategory("Caring for older people", profile.skills)).toBeNull();
  });

  test("drops a project once all its lines are hidden", () => {
    const names = build({ hidden: ["garden-1", "garden-2"] }).projects.map(({ name }) => name);
    expect(names).toHaveLength(profile.projects.length - 1);
    expect(names).not.toContain("Community Garden Planner");
  });

  test("uses edits, unless the profile text has changed since", () => {
    const edit = (original: string) => ({ "recipe-1": { original, text: "Wrote a cost tool.", isConfirmed: false } });
    const original = profile.projects.flatMap(({ bullets }) => bullets).find(({ id }) => id === "recipe-1")!.text;
    expect(JSON.stringify(build({ edits: edit(original) }))).toContain("Wrote a cost tool.");
    expect(JSON.stringify(build({ edits: edit("Older text") }))).not.toContain("Wrote a cost tool.");
  });
});

test("a new claim needs confirming, but not if the line is hidden", () => {
  const original = review().find(({ id }) => id === "recipe-1")!.text;
  const edits = { "recipe-1": { original, text: "Led a team of 12.", isConfirmed: false } };
  const isBlocked = (tailoring: Partial<Tailoring>) => review(tailoring).some(needsConfirming);
  expect(isBlocked({ edits })).toBe(true);
  expect(isBlocked({ edits, hidden: ["recipe-1"] })).toBe(false);
  expect(isBlocked({ edits: { "recipe-1": { ...edits["recipe-1"], isConfirmed: true } } })).toBe(false);
});

describe("fitting", () => {
  test("hides the fewest, least relevant lines", async () => {
    const lines = review();
    const hidden = await fitToPage(lines, async (ids) => ids.length >= 3);
    expect(hidden).toHaveLength(3);
    const score = (id: string) => lines.find((line) => line.id === id)!.score;
    const highestHidden = Math.max(...hidden!.map(score));
    const others = lines.filter(({ id, section }) => !hidden!.includes(id) && section !== "Experience" && id !== "summary");
    expect(Math.min(...others.map(({ score }) => score))).toBeGreaterThanOrEqual(highestHidden);
  });

  test("keeps the summary and one line per job, and says when that's not enough", async () => {
    const tried: string[][] = [];
    const result = await fitToPage(review(), async (ids) => (tried.push(ids), false));
    expect(result).toBeUndefined();
    const most = tried.at(-1)!;
    expect(most).not.toContain("summary");
    expect(["brightpath-1", "brightpath-2"].filter((id) => !most.includes(id))).toHaveLength(1);
  });

  describe("without a job", () => {
    const bullets = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, i) => ({ id: `${prefix}${i + 1}`, text: `${prefix} ${i + 1}` }));
    const job = (id: string, dates: string | undefined) => ({ id, role: "Baker", dates, bullets: bullets(id, 3) });
    const order = (changes: Partial<Profile>, hidden: string[] = []) => {
      const general = { ...emptyProfile, name: "Ada", ...changes };
      return oldestExtrasFirst(general, reviewLines(general, { ...emptyTailoring, hidden }, [], ""));
    };

    test("trims extras of older jobs, then projects, then the newest job, before removing anything whole", () => {
      const result = order({
        summary: "A baker.",
        experience: [job("new", "2023 – Present"), job("mid", "2020 – 2023"), job("old", "2015 – 2019")],
        projects: [{ id: "p", name: "Stall", technologies: [], bullets: bullets("p", 2) }],
        achievements: bullets("a", 2),
        certifications: bullets("c", 1),
      });
      expect(result).toEqual(["old3", "old2", "mid3", "mid2", "p2", "new3", "new2", "a2", "a1", "c1", "p1"]);
    });

    test("goes by the dates when the oldest job is listed first, and by the list when dates are missing", () => {
      expect(order({ experience: [job("old", "2015 – 2019"), job("new", "Mar 2021 – present")] })[0]).toBe("old3");
      expect(order({ experience: [job("new", "3 months"), job("old", "2015")] })[0]).toBe("old3");
      expect(order({ experience: [job("late", "2020"), job("early", "2020")] })[0]).toBe("early3");
    });

    test("keeps the last visible line of a job, even with hidden ones or two jobs of the same name", () => {
      expect(order({ experience: [job("a", "2020"), job("b", "2020")] }, ["b1", "b2"])).toEqual(["a3", "a2"]);
    });

    test("leaves the user's own order alone", () => {
      const general = buildResume(profile, reviewLines(profile, emptyTailoring, [], ""), [], emptyTailoring);
      expect(general.projects.map(({ name }) => name)).toEqual(profile.projects.map(({ name }) => name));
      expect(general.skills.map(({ skills }) => skills)).toEqual(profile.skills.map(({ skills }) => skills));
    });
  });

  test("hides nothing when it already fits", async () => {
    expect(await fitToPage(review(), async () => true)).toEqual([]);
  });
});

describe("AI chat prompt and reply", () => {
  const requirement = (label: string, quote: string, extra: object = {}) => ({ label, anyOf: [label], importance: "required", quote, ...extra });
  const wrap = (value: object) => `Sure! Here it is:\n\`\`\`json\n${JSON.stringify(value)}\n\`\`\`\nGood luck!`;

  test("the prompt has the job and lines but no name or contacts", () => {
    const prompt = buildPrompt(job, profile);
    expect(prompt).toContain("Solid PostgreSQL skills");
    expect(prompt).toContain("brightpath-1");
    for (const { text } of [{ text: profile.name }, ...profile.contacts]) expect(prompt).not.toContain(text);
  });

  test("code, not the chat, decides what is matched", async () => {
    const reply = wrap({
      requirements: [
        requirement("PostgreSQL", "Solid PostgreSQL skills"),
        requirement("Kubernetes", "Docker and Kubernetes", { status: "matched", factId: "f1", reason: "Trust me." }),
        requirement("Haskell", "expert in Haskell"),
      ],
      rewrites: [{ lineId: "recipe-1", text: "Led a team of 9." }, { lineId: "made-up", text: "Nothing." }],
    });
    const { analysis, suggestions } = await importReply(reply, job, profile);
    expect(analysis!.matches.map(({ label, status }) => [label, status])).toEqual([
      ["PostgreSQL", "matched"],
      ["Kubernetes", "likely"],
    ]);
    expect(analysis!.unverifiedCount).toBe(1);
    expect(suggestions).toEqual({ "recipe-1": "Led a team of 9." });

    const line = review({ suggestions }).find(({ id }) => id === "recipe-1")!;
    expect(line.suggestion).toMatchObject({ source: "ai" });
    expect(line.suggestion!.concerns.length).toBeGreaterThan(0);
    expect(line.current).not.toContain("Led");
  });

  test("accepts trailing commas and rewrites alone", async () => {
    const reply = `{"rewrites": [{"lineId": "recipe-1", "text": "Wrote a cost tool.",},]}`;
    expect(await importReply(reply, job, profile)).toEqual({ analysis: null, suggestions: { "recipe-1": "Wrote a cost tool." } });
  });

  test.each([
    ["no JSON", "I can't help with that."],
    ["cut-off JSON", '{"requirements": [{"label": "Go"}'],
    ["the wrong shape", '{"requirements": "none"}'],
    ["nothing usable", '{"requirements": []}'],
  ])("explains a reply with %s", async (_name, reply) => {
    await expect(importReply(reply, job, profile)).rejects.toThrow(ReplyError);
  });
});

describe("saving a skill to the profile", () => {
  test("future jobs find it as a match", async () => {
    const updated = addSkill(profile, { skill: "Kubernetes", category: "cloud" });
    expect(updated.skills.map(({ category }) => category)).toEqual(profile.skills.map(({ category }) => category));
    const { analysis } = await analyzeJob(job, updated, offlineClient);
    expect(matches.find(({ label }) => label === "Kubernetes")!.status).not.toBe("matched");
    expect(analysis.matches.find(({ label }) => label === "Kubernetes")!.status).toBe("matched");
  });

  test("doesn't repeat one listed under another name, and adds new groups", () => {
    expect(addSkill(profile, { skill: "Postgres", category: "Databases" })).toBe(profile);
    expect(addSkill(profile, { skill: "Kafka", category: "Messaging" }).skills.at(-1)).toMatchObject({
      category: "Messaging",
      skills: ["Kafka"],
    });
  });

  test("lists it once on the resume it was confirmed for", () => {
    const listed = { skill: "Kubernetes", category: "Cloud" };
    const tailoring = { ...emptyTailoring, answers: { [idOf("Kubernetes")]: { have: true, listed } } };
    const resume = buildResume(addSkill(profile, listed), review(tailoring), matches, tailoring);
    expect(resume.skills.flatMap(({ skills }) => skills).filter((skill) => skill === "Kubernetes")).toHaveLength(1);
  });
});

describe("the example profile", () => {
  test("is recognized until its last made-up fact is gone, but shared skills don't count", () => {
    expect(findExampleFacts(profile, profile)).toContain(profile.name);
    const own = { ...emptyProfile, name: "Ada", skills: profile.skills };
    expect(findExampleFacts(own, profile)).toEqual([]);
    const leftover = profile.projects[0]!;
    expect(findExampleFacts({ ...own, projects: [{ ...leftover, bullets: [] }] }, profile)).toEqual([leftover.name]);
  });

  test("a profile needs more than a name to make a resume", () => {
    expect(hasContent({ ...emptyProfile, name: "Ada", summary: "Hello" })).toBe(false);
    expect(hasContent(profile)).toBe(true);
  });
});
