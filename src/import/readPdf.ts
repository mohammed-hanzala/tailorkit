import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { startsWithBullet } from "./normalize.ts";
import { findSection } from "./sections.ts";
import { ImportError, type SourceLink, type SourceText } from "./types.ts";

const MAX_PAGES = 10;

/** A printed line. Measurements are in pt; `bottom` counts up from the bottom of the page. */
interface PrintedLine {
  page: number;
  text: string;
  left: number;
  /** Where the words start, after any bullet. Unknown if there's only a bullet. */
  textLeft: number | undefined;
  right: number;
  bottom: number;
  fontSize: number;
}

interface TextItem {
  str: string;
  transform: number[];
  width: number;
}

/** Gaps wider than this many font sizes separate parts of a line, such as a job title and its dates. */
const PART_GAP = 1.1;
/** Justified text has wide gaps too, but they're all about the same width. */
const JUSTIFIED_GAPS = 4;
/** Lines further apart than this many font sizes aren't in the same paragraph. */
const PARAGRAPH_GAP = 1.65;

interface Piece {
  text: string;
  left: number;
  right: number;
  bottom: number;
  fontSize: number;
}

const gapBefore = (pieces: Piece[], index: number) => pieces[index]!.left - pieces[index - 1]!.right;

function toLine(pieces: Piece[], page: number): PrintedLine {
  const [first, second] = pieces as [Piece, Piece | undefined];
  const fontSize = Math.max(...pieces.map((piece) => piece.fontSize));
  const wordGaps = pieces.slice(1).map((_, index) => gapBefore(pieces, index + 1)).filter((gap) => gap > fontSize * 0.12);
  const typicalGap = wordGaps.toSorted((a, b) => a - b)[Math.floor(wordGaps.length / 2)] ?? 0;
  const partGap = Math.max(fontSize * PART_GAP, wordGaps.length >= JUSTIFIED_GAPS ? typicalGap * 2 : 0);

  const isBulletAlone = first.text.trim().length === 1 && startsWithBullet(`${first.text} `);
  const text = pieces.reduce((line, piece, index) => {
    if (index === 0) return piece.text;
    const gap = gapBefore(pieces, index);
    const isAfterBullet = index === 1 && isBulletAlone;
    return line + (isAfterBullet ? " " : gap > partGap ? "\t" : gap > fontSize * 0.12 ? " " : "") + piece.text;
  }, "");
  return {
    page,
    text,
    left: first.left,
    textLeft: isBulletAlone ? second?.left : first.left,
    right: Math.max(...pieces.map(({ right }) => right)),
    bottom: first.bottom,
    fontSize,
  };
}

/** pdf.js can mistake the tight fit of "Yo" for a gap, giving "Y our". No word is just "Y" before these letters. */
const SPLIT_Y = /(?<!\p{L})Y (?=[eou]\p{Ll})/gu;

function joinItems(items: TextItem[], page: number): PrintedLine[] {
  const lines: Piece[][] = [];
  for (const { str, transform, width } of items) {
    if (str.trim() === "") continue;
    const [left, bottom] = [transform[4]!, transform[5]!];
    const piece = { text: str.replace(SPLIT_Y, "Y"), left, right: left + width, bottom, fontSize: Math.hypot(transform[2]!, transform[3]!) };
    const last = lines.at(-1)?.at(-1);
    const isSameLine =
      last && Math.abs(last.bottom - bottom) < piece.fontSize * 0.25 && left - last.right > -piece.fontSize * 0.5;
    if (isSameLine) lines.at(-1)!.push(piece);
    else lines.push([piece]);
  }
  return lines.map((pieces) => toLine(pieces, page));
}

const ONLY_EMAIL = /^\S+@\S+$/;

/** Whether a line only exists because the one before it ran out of room. */
function isContinuation(line: PrintedLine, previous: PrintedLine, all: PrintedLine[]): boolean {
  const start = previous.textLeft ?? previous.left;
  const drop = previous.bottom - line.bottom;
  if (
    line.page !== previous.page ||
    startsWithBullet(line.text) ||
    findSection(line.text) ||
    findSection(previous.text) ||
    // An email address on its own line belongs to neither neighbor.
    ONLY_EMAIL.test(line.text.trim()) ||
    ONLY_EMAIL.test(previous.text.trim()) ||
    previous.text.includes("\t") ||
    Math.abs(line.fontSize - previous.fontSize) > 0.3 ||
    drop <= 0 ||
    drop > line.fontSize * PARAGRAPH_GAP ||
    (Math.abs(line.left - start) > 3 && !(startsWithBullet(previous.text) && line.left > previous.left))
  ) {
    return false;
  }
  // If the next word would have fitted on the line above, the break was deliberate.
  const columnRight = Math.max(
    ...all
      .filter((other) => other.page === line.page && Math.abs(other.left - previous.left) < 40)
      .map(({ right }) => right),
  );
  const firstWord = line.text.trim().split(/\s/)[0]!;
  const wordWidth = ((line.right - line.left) * (firstWord.length + 1)) / line.text.length;
  return previous.right + wordWidth > columnRight;
}

const INDENT = { min: 8, max: 60 };

/**
 * Browsers draw bullets as shapes, which leaves no bullet in the text. In sections without any, lines set in
 * from the others must be the list items.
 */
function markIndentedLines(lines: PrintedLine[]): PrintedLine[] {
  const marked: PrintedLine[] = [];
  for (let start = 0; start < lines.length; ) {
    const next = lines.findIndex((line, index) => index > start && findSection(line.text) !== undefined);
    const end = next === -1 ? lines.length : next;
    const [heading, ...content] = lines.slice(start, end) as [PrintedLine, ...PrintedLine[]];
    const isAtMargin = (line: PrintedLine) => Math.abs(line.left - heading.left) < 3;
    const canMark = findSection(heading.text) && content.some(isAtMargin) && !content.some(({ text }) => startsWithBullet(text));
    marked.push(
      heading,
      ...content.map((line) => {
        const indent = line.left - heading.left;
        const isItem = canMark && indent > INDENT.min && indent < INDENT.max && !line.text.includes("\t");
        return isItem ? { ...line, text: `• ${line.text}`, textLeft: line.left } : line;
      }),
    );
    start = end;
  }
  return marked;
}

/** Puts wrapped lines back together. */
function joinLines(lines: PrintedLine[]): string {
  let text = "";
  const marked = markIndentedLines(lines);
  lines.forEach((line, index) => {
    const previous = lines[index - 1];
    // Whether lines belong together depends on what was printed, not on the bullets added since.
    if (previous && isContinuation(line, previous, lines)) {
      text += (/\p{L}-$/u.test(text) ? "" : " ") + line.text.trim();
      return;
    }
    const isApart =
      previous && line.page === previous.page && previous.bottom - line.bottom > line.fontSize * PARAGRAPH_GAP;
    text += (index === 0 ? "" : isApart ? "\n\n" : "\n") + marked[index]!.text;
  });
  return text;
}

interface Annotation {
  subtype?: string;
  url?: string;
  rect?: number[];
}

/** Pairs each link on the page with the words printed inside its box. */
function readLinks(annotations: Annotation[], items: TextItem[]): SourceLink[] {
  return annotations.flatMap(({ subtype, url, rect }) => {
    if (subtype !== "Link" || !url || !rect) return [];
    const [left, bottom, right, top] = rect as [number, number, number, number];
    const words = items
      .filter(({ transform }) => transform[5]! >= bottom - 1 && transform[5]! < top)
      .flatMap(({ str, transform, width }) =>
        // One item can hold a whole line, so where each word sits has to be estimated.
        [...str.matchAll(/\S+/g)].filter(({ 0: word, index }) => {
          const middle = transform[4]! + (width * (index + word.length / 2)) / str.length;
          return middle > left && middle < right && /[\p{L}\p{N}]/u.test(word);
        }),
      );
    const text = words.map(([word]) => word).join(" ");
    return text ? [{ text, url }] : [];
  });
}

/** Reads a PDF in the order it was written, putting wrapped lines back together. */
export async function readPdf(bytes: Uint8Array): Promise<SourceText> {
  // pdf.js takes ownership of the buffer it is given, so pass a copy.
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  try {
    const document = await task.promise;
    if (document.numPages > MAX_PAGES) {
      throw new ImportError(`This PDF has ${document.numPages} pages. Resumes of up to ${MAX_PAGES} pages can be imported.`);
    }
    const lines: PrintedLine[] = [];
    const links: SourceLink[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const items = (await page.getTextContent()).items.filter((item): item is typeof item & TextItem => "str" in item);
      lines.push(...joinItems(items, number));
      links.push(...readLinks(await page.getAnnotations(), items));
    }
    return { text: joinLines(lines), links };
  } catch (error) {
    if (error instanceof ImportError) throw error;
    if (error instanceof Error && error.name === "PasswordException") {
      throw new ImportError("This PDF is locked with a password. Save a copy without one, or paste the text.");
    }
    throw new ImportError("This PDF couldn’t be read. It may be damaged. Try pasting the text.");
  } finally {
    await task.destroy();
  }
}
