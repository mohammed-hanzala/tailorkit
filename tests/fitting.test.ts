import { readFile } from "node:fs/promises";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { renderPdf } from "../src/export/exportPdf.ts";
import { resumeToProfile, type Profile } from "../src/profile/schema.ts";
import { resumeSchema } from "../src/resume/schema.ts";
import { buildResume } from "../src/tailoring/buildResume.ts";
import { fitToPage, measureFit, oldestExtrasFirst } from "../src/tailoring/fitting.ts";
import { reviewLines } from "../src/tailoring/review.ts";
import { emptyTailoring } from "../src/tailoring/types.ts";
import { TEMPLATE_CHOICES } from "../src/templates/catalog.ts";
import { getTemplate } from "../src/templates/index.ts";

let browser: Browser;
let sample: Profile;

beforeAll(async () => {
  browser = await chromium.launch();
  sample = resumeToProfile(resumeSchema.parse(JSON.parse(await readFile("samples/resume.json", "utf8"))));
});

afterAll(async () => {
  await browser?.close();
});

const withAwards = (count: number, text = "Award"): Profile => ({
  ...sample,
  achievements: [
    ...sample.achievements,
    ...Array.from({ length: count }, (_, i) => ({ id: `extra-${i}`, text: `${text} ${i}` })),
  ],
});

describe.each(TEMPLATE_CHOICES)("$name template", ({ id }) => {
  const template = getTemplate(id);

  /** Prints a profile without the hidden lines and measures the result. */
  const measure = async (profile: Profile, hidden: string[] = []) => {
    const tailoring = { ...emptyTailoring, hidden };
    const lines = reviewLines(profile, tailoring, [], "");
    const { info } = await renderPdf(browser, template, buildResume(profile, lines, [], tailoring));
    return { lines, fit: measureFit(info, template.layout, lines) };
  };

  test("the free space it reports is exactly what fits", async () => {
    const { fit } = await measure(sample);
    expect(fit).toMatchObject({ fits: true, extraLines: 0 });
    expect(fit.freeLines).toBeGreaterThan(0);

    expect((await measure(withAwards(fit.freeLines))).fit).toMatchObject({ fits: true, freeLines: 0 });
    expect((await measure(withAwards(fit.freeLines + 1))).fit).toMatchObject({ fits: false, extraLines: 1 });
  });

  test("hides just enough to fit on one page", async () => {
    const profile = withAwards(14);
    const { lines } = await measure(profile);
    const hidden = await fitToPage(lines, async (ids) => (await measure(profile, ids)).fit.fits);

    expect((await measure(profile, hidden)).fit.fits).toBe(true);
    expect((await measure(profile, hidden!.slice(0, -1))).fit.fits).toBe(false);
  });

  test("fits a general resume by trimming, and never empties a job", async () => {
    const job = (year: number) => ({
      id: `job-${year}`,
      role: "Analyst",
      organization: `Office ${year}`,
      dates: `${year}`,
      bullets: Array.from({ length: 5 }, (_, i) => ({ id: `${year}-${i}`, text: `Prepared report ${i} for ${year}` })),
    });
    const profile = { ...sample, experience: [job(2024), job(2020), job(2016)] };
    const { lines } = await measure(profile);
    const order = oldestExtrasFirst(profile, lines);
    const hidden = (await fitToPage(lines, async (ids) => (await measure(profile, ids)).fit.fits, order))!;

    expect((await measure(profile, hidden)).fit.fits).toBe(true);
    expect(hidden.slice(0, 5)).toEqual(["2016-4", "2016-3", "2016-2", "2016-1", "2020-4"]);
    expect(["2024-0", "2020-0", "2016-0"].filter((id) => hidden.includes(id))).toEqual([]);
  });

  test("finds lines that end with a word on its own", async () => {
    const word = "planning ";
    const endings = [];
    for (let count = 10; count <= 16; count++) {
      const profile = { ...sample, achievements: [{ id: "long", text: `${word.repeat(count)}end` }] };
      endings.push(...(await measure(profile)).fit.shortEndings);
    }
    expect(endings.length).toBeGreaterThan(0);
    expect(endings.every(({ id, ending }) => id === "long" && ending.endsWith("end"))).toBe(true);
  });
});
