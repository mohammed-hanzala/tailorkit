import { readFile } from "node:fs/promises";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, expect, test } from "vitest";
import { exportPdf, PageOverflowError } from "../src/export/exportPdf.ts";
import { compareLayout } from "../src/pdf/compareLayout.ts";
import { inspectPdf } from "../src/pdf/inspectPdf.ts";
import { resumeSchema, type Resume } from "../src/resume/schema.ts";
import { classicTemplate } from "../src/templates/classic/index.ts";

let browser: Browser;
let sample: Resume;

beforeAll(async () => {
  browser = await chromium.launch();
  sample = resumeSchema.parse(JSON.parse(await readFile("samples/resume.json", "utf8")));
});

afterAll(async () => {
  await browser?.close();
});

async function extractText(resume: Resume): Promise<string> {
  const { pdf } = await exportPdf(browser, classicTemplate, resume);
  const { lines } = await inspectPdf(pdf);
  return lines.map(({ text }) => text).join("\n");
}

test("matches the LaTeX reference", async () => {
  const { pdf, pageCount } = await exportPdf(browser, classicTemplate, sample);
  const reference = await inspectPdf(await readFile("tests/fixtures/classic-reference.pdf"));
  const { matched, missing, extra } = compareLayout(reference, await inspectPdf(pdf));

  expect(pageCount).toBe(1);
  expect(extra).toEqual([]);
  expect(missing).toEqual([]);

  for (const { text, left, right, gap } of matched) {
    expect(Math.abs(gap), `line spacing: ${text}`).toBeLessThan(0.3);
    expect(Math.abs(left), `left edge: ${text}`).toBeLessThan(0.5);
    expect(Math.abs(right), `right edge: ${text}`).toBeLessThan(3);
  }
});

test("refuses to export a resume that doesn't fit", async () => {
  const achievements = Array.from({ length: 20 }, (_, i) => ({ id: `a${i}`, text: `Award ${i}` }));
  const result = exportPdf(browser, classicTemplate, { ...sample, achievements });

  await expect(result).rejects.toThrow(PageOverflowError);
  await expect(result).rejects.toMatchObject({ pageCount: 2, maxPages: 1 });
});

test("allows more pages when asked", async () => {
  const achievements = Array.from({ length: 20 }, (_, i) => ({ id: `a${i}`, text: `Award ${i}` }));
  const { pageCount } = await exportPdf(
    browser,
    classicTemplate,
    { ...sample, achievements },
    { maxPages: 2 },
  );
  expect(pageCount).toBe(2);
});

test("prints markup and special characters as plain text", async () => {
  const text = `<b>R&D</b> </style> "50%" {a_b} #1 $5`;
  const resume = resumeSchema.parse({ name: "Ada", achievements: [{ id: "a", text }] });
  expect(await extractText(resume)).toContain(text);
});

test("leaves out empty sections", async () => {
  expect(await extractText(resumeSchema.parse({ name: "Ada" }))).toBe("Ada");
});
