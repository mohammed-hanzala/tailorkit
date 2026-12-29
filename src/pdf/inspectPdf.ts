import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

/** One horizontal run of text. Coordinates are in pt from the page's top-left corner. */
export interface PdfLine {
  page: number;
  text: string;
  left: number;
  right: number;
  baseline: number;
}

export interface PdfInfo {
  pageCount: number;
  widthPt: number;
  heightPt: number;
  lines: PdfLine[];
}

/** Text on one baseline belongs to one line, even when tabs or alignment split it. */
const BASELINE_TOLERANCE_PT = 1;

/** Reads page count, page size and text lines in content order, as a text extractor sees them. */
export async function inspectPdf(pdf: Uint8Array): Promise<PdfInfo> {
  // pdf.js takes ownership of the buffer it is given, so pass a copy.
  const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
  const document = await task.promise;

  try {
    const lines: PdfLine[] = [];
    let widthPt = 0;
    let heightPt = 0;

    for (let page = 1; page <= document.numPages; page++) {
      const pdfPage = await document.getPage(page);
      const viewport = pdfPage.getViewport({ scale: 1 });
      if (page === 1) {
        widthPt = viewport.width;
        heightPt = viewport.height;
      }

      const { items } = await pdfPage.getTextContent();
      for (const item of items) {
        if (!("str" in item) || item.str.trim() === "") continue;

        const left = item.transform[4] as number;
        const right = left + item.width;
        const baseline = viewport.height - (item.transform[5] as number);
        const previous = lines.at(-1);

        if (
          previous?.page === page &&
          Math.abs(previous.baseline - baseline) < BASELINE_TOLERANCE_PT
        ) {
          const needsSpace = left - previous.right > 1;
          previous.text += (needsSpace ? " " : "") + item.str;
          previous.left = Math.min(previous.left, left);
          previous.right = Math.max(previous.right, right);
        } else {
          lines.push({ page, text: item.str, left, right, baseline });
        }
      }
    }

    return { pageCount: document.numPages, widthPt, heightPt, lines };
  } finally {
    await task.destroy();
  }
}
