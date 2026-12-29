import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { exportPdf } from "../src/export/exportPdf.ts";
import { importFile } from "../src/import/readResume.ts";
import { resumeSchema, type Resume } from "../src/resume/schema.ts";
import { TEMPLATE_CHOICES } from "../src/templates/catalog.ts";
import { getTemplate } from "../src/templates/index.ts";

let browser: Browser;
let sample: Resume;

beforeAll(async () => {
  browser = await chromium.launch();
  sample = resumeSchema.parse(JSON.parse(await readFile("samples/resume.json", "utf8")));
});

afterAll(async () => {
  await browser?.close();
});

describe.each(TEMPLATE_CHOICES)("$name template", ({ id }) => {
  test("can be read back, as the software that screens applicants does", async () => {
    const { pdf } = await exportPdf(browser, getTemplate(id), sample);
    const { profile } = await importFile(pdf);

    expect(profile.name).toBe(sample.name);
    expect(profile.contacts.map(({ text, url }) => ({ text, url }))).toEqual(sample.contacts);
    expect(profile.summary).toBe(sample.summary);
    expect(profile.skills.map(({ category, skills }) => ({ category, skills }))).toEqual(sample.skills);
    const jobs = (entries: Resume["experience"]) =>
      entries.map(({ role, organization, dates, bullets }) => ({ role, organization, dates, bullets: bullets.map(({ text }) => text) }));
    expect(jobs(profile.experience)).toEqual(jobs(sample.experience));
    const projects = (entries: Resume["projects"]) =>
      entries.map(({ name, technologies, bullets }) => ({ name, technologies, bullets: bullets.map(({ text }) => text) }));
    expect(projects(profile.projects)).toEqual(projects(sample.projects));
    expect(profile.education.map(({ dates }) => dates)).toEqual(sample.education.map(({ dates }) => dates));
    expect(profile.certifications).toHaveLength(sample.certifications.length);
    expect(profile.achievements.map(({ text }) => text)).toEqual(sample.achievements.map(({ text }) => text));
  });

  test("handles a nearly empty resume and has a picture", async () => {
    const { pageCount } = await exportPdf(browser, getTemplate(id), resumeSchema.parse({ name: "Ada <b>" }));
    expect(pageCount).toBe(1);
    expect(existsSync(`public/templates/${id}.png`)).toBe(true);
  });
});

test("an unknown template falls back to the default", () => {
  expect(getTemplate("removed").id).toBe("classic");
});
