import type { Browser } from "playwright";
import { inspectPdf, type PdfInfo } from "../pdf/inspectPdf.ts";
import type { Resume } from "../resume/schema.ts";
import type { ResumeTemplate } from "../templates/template.ts";

/**
 * On Windows, Chromium rounds each letter's width to a whole pixel, which shifts text and changes
 * line breaks. Laying out at 8x and scaling back down shrinks that error to an eighth of a pixel.
 */
const LAYOUT_SCALE = 8;

export interface ExportOptions {
  maxPages?: number;
}

export interface ExportResult {
  pdf: Uint8Array;
  pageCount: number;
}

/** Thrown instead of returning a PDF that is longer than allowed. */
export class PageOverflowError extends Error {
  constructor(
    readonly pageCount: number,
    readonly maxPages: number,
    /** The lines that didn't fit, in reading order. */
    readonly overflowingLines: string[],
  ) {
    super(
      `Resume needs ${pageCount} pages but the limit is ${maxPages}. ` +
        `Text that didn't fit starts at: "${overflowingLines[0] ?? ""}"`,
    );
    this.name = "PageOverflowError";
  }
}

/** Renders a resume of any length, along with where its text landed. */
export async function renderPdf(
  browser: Browser,
  template: ResumeTemplate,
  resume: Resume,
): Promise<{ pdf: Uint8Array; info: PdfInfo }> {
  const pdf = await htmlToPdf(browser, template.render(resume));
  return { pdf, info: await inspectPdf(pdf) };
}

export async function exportPdf(
  browser: Browser,
  template: ResumeTemplate,
  resume: Resume,
  { maxPages = 1 }: ExportOptions = {},
): Promise<ExportResult> {
  const { pdf, info } = await renderPdf(browser, template, resume);
  const { pageCount, lines } = info;

  if (pageCount > maxPages) {
    const overflow = lines.filter(({ page }) => page > maxPages).map(({ text }) => text);
    throw new PageOverflowError(pageCount, maxPages, overflow);
  }
  return { pdf, pageCount };
}

async function htmlToPdf(browser: Browser, content: string): Promise<Uint8Array> {
  // Templates are self-contained, so scripts and network access are never needed.
  const context = await browser.newContext({ javaScriptEnabled: false, offline: true });
  try {
    const page = await context.newPage();
    await page.emulateMedia({ media: "print" });
    await page.setContent(content, { waitUntil: "load" });

    // Zoom `body`, not the root element, which would also enlarge the @page margins.
    await page.evaluate((zoom) => {
      document.body.style.zoom = String(zoom);
    }, LAYOUT_SCALE);

    const failedFonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === "error").map((f) => f.family);
    });
    // A silent fallback font would change every line break.
    if (failedFonts.length > 0) throw new Error(`Fonts failed to load: ${failedFonts.join(", ")}`);

    return await page.pdf({
      preferCSSPageSize: true,
      printBackground: true,
      tagged: true,
      scale: 1 / LAYOUT_SCALE,
    });
  } finally {
    await context.close();
  }
}
