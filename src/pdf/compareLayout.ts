import type { PdfInfo, PdfLine } from "./inspectPdf.ts";

/** Differences are actual minus reference, in pt. */
export interface LineDifference {
  text: string;
  left: number;
  right: number;
  /** Change in distance from the previous matched line, so one shift isn't reported repeatedly. */
  gap: number;
}

export interface LayoutComparison {
  matched: LineDifference[];
  /** Lines only in the reference. */
  missing: string[];
  /** Lines only in the actual PDF. */
  extra: string[];
}

const sameText = (a: PdfLine, b: PdfLine) =>
  a.text.replace(/\s+/g, "") === b.text.replace(/\s+/g, "");

/** Compares two single-page PDFs line by line. */
export function compareLayout(reference: PdfInfo, actual: PdfInfo): LayoutComparison {
  const result: LayoutComparison = { matched: [], missing: [], extra: [] };
  let next = 0;
  let previous = { reference: 0, actual: 0 };

  for (const expected of reference.lines) {
    const index = actual.lines.findIndex((line, i) => i >= next && sameText(line, expected));
    if (index === -1) {
      result.missing.push(expected.text);
      continue;
    }

    const found = actual.lines[index]!;
    result.extra.push(...actual.lines.slice(next, index).map(({ text }) => text));
    result.matched.push({
      text: expected.text,
      left: found.left - expected.left,
      right: found.right - expected.right,
      gap: found.baseline - previous.actual - (expected.baseline - previous.reference),
    });
    previous = { reference: expected.baseline, actual: found.baseline };
    next = index + 1;
  }

  result.extra.push(...actual.lines.slice(next).map(({ text }) => text));
  return result;
}
