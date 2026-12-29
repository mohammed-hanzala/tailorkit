import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { resumeSchema } from "../src/resume/schema.ts";
import { TEMPLATE_CHOICES } from "../src/templates/catalog.ts";
import { getTemplate } from "../src/templates/index.ts";

/** Takes the pictures shown in the template picker, using the made-up sample resume. Run after changing a template. */
const resume = resumeSchema.parse(JSON.parse(await readFile("samples/resume.json", "utf8")));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 0.6 });
await mkdir("public/templates", { recursive: true });
for (const { id } of TEMPLATE_CHOICES) {
  await page.setContent(getTemplate(id).render(resume));
  // Screens ignore the page margins that printing uses.
  await page.addStyleTag({ content: "body { margin: 48px 56px !important }" });
  await page.screenshot({ path: `public/templates/${id}.png` });
}
await browser.close();
