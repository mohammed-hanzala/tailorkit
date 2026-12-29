import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { chromium } from "playwright";
import { exportPdf } from "../src/export/exportPdf.ts";
import { resumeSchema } from "../src/resume/schema.ts";
import { DEFAULT_TEMPLATE_ID } from "../src/templates/catalog.ts";
import { getTemplate } from "../src/templates/index.ts";

const [input = "samples/resume.json", output = "output/resume.pdf", templateId = DEFAULT_TEMPLATE_ID] = process.argv.slice(2);

const resume = resumeSchema.parse(JSON.parse(await readFile(input, "utf8")));
const browser = await chromium.launch();
try {
  const { pdf, pageCount } = await exportPdf(browser, getTemplate(templateId), resume);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, pdf);
  console.log(`Saved ${output} (${pageCount} page)`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
