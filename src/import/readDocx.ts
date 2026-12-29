import { strFromU8, unzipSync } from "fflate";
import { ImportError, type SourceLink, type SourceText } from "./types.ts";

/** A small file can unpack to a huge one, so only the needed parts are read, up to this size in total. */
const MAX_UNPACKED_BYTES = 20 * 1024 * 1024;
const NEEDED_PARTS = /^word\/(document|header\d*|_rels\/document\.xml|_rels\/header\d*\.xml)\.(xml|rels)$/;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, name: string) => {
    if (!name.startsWith("#")) return ENTITIES[name] ?? whole;
    const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

const attribute = (attributes: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(attributes)?.[1];

function readLinkTargets(xml = ""): Map<string, string> {
  return new Map(
    [...xml.matchAll(/<Relationship\b([^>]*)>/g)].flatMap(([, attributes = ""]) => {
      const [id, target] = [attribute(attributes, "Id"), attribute(attributes, "Target")];
      return id && target && attribute(attributes, "TargetMode") === "External" ? [[id, decodeXml(target)]] : [];
    }),
  );
}

interface Paragraph {
  text: string;
  isListItem: boolean;
}

const TAGS = /<(\/?)w:(p|t|tab|br|cr|noBreakHyphen|numId|pStyle|hyperlink|tr|tc)\b([^>]*)>([^<]*)/g;

/** Walks through one part of the document, such as its body or a page header. */
function readPart(xml: string, targets: Map<string, string>): SourceText {
  const links: SourceLink[] = [];
  const lines: string[] = [];
  // Text boxes put paragraphs inside paragraphs, and tables can be nested.
  const paragraphs: Paragraph[] = [];
  const rows: string[][][] = [];
  let link: { url: string; start: number } | undefined;

  const write = (text: string) => {
    const paragraph = paragraphs.at(-1);
    if (paragraph) paragraph.text += text;
  };

  // Word repeats text boxes in an older format, as a fallback.
  const content = xml.replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, "");
  for (const [, slash, tag, attributes = "", following = ""] of content.matchAll(TAGS)) {
    const isClosing = slash === "/";
    const isEmpty = attributes.endsWith("/");
    const paragraph = paragraphs.at(-1);

    if (tag === "t" && !isClosing && !isEmpty) write(decodeXml(following));
    // Tab stops in the paragraph's settings have a position; tabs in the text don't.
    else if (tag === "tab" && !attribute(attributes, "w:pos")) write("\t");
    else if ((tag === "br" || tag === "cr") && !isClosing) write("\n");
    else if (tag === "noBreakHyphen") write("-");
    else if (tag === "numId" && paragraph) paragraph.isListItem = attribute(attributes, "w:val") !== "0";
    else if (tag === "pStyle" && paragraph && /^List ?(Bullet|Number)/i.test(attribute(attributes, "w:val") ?? "")) {
      paragraph.isListItem = true;
    } else if (tag === "hyperlink" && paragraph) {
      if (!isClosing) {
        const url = targets.get(attribute(attributes, "r:id") ?? "");
        link = url ? { url, start: paragraph.text.length } : undefined;
      } else if (link) {
        const text = paragraph.text.slice(link.start).trim();
        if (text) links.push({ text, url: link.url });
        link = undefined;
      }
    } else if (tag === "p" && !isClosing) {
      if (isEmpty) lines.push("");
      else paragraphs.push({ text: "", isListItem: false });
    } else if (tag === "p") {
      const { text, isListItem } = paragraphs.pop() ?? { text: "", isListItem: false };
      const finished = isListItem && text.trim() ? `• ${text.trim()}` : text;
      (rows.at(-1)?.at(-1) ?? lines).push(finished);
    } else if (tag === "tr" && !isClosing) rows.push([]);
    else if (tag === "tc" && !isClosing) rows.at(-1)?.push([]);
    else if (tag === "tr") {
      const cells = (rows.pop() ?? []).map((cell) => cell.filter((line) => line.trim()));
      // A row of short cells reads as one line; bigger cells are columns to read one after the other.
      const isOneLine = cells.every((cell) => cell.length <= 1);
      const read = isOneLine ? [cells.flat().join("\t")] : cells.flat();
      (rows.at(-1)?.at(-1) ?? lines).push(...read);
    }
  }
  return { text: lines.join("\n"), links };
}

/** Reads a Word document, including page headers, where contact details often are. */
export function readDocx(bytes: Uint8Array): SourceText {
  let unpackedBytes = 0;
  let parts: Record<string, Uint8Array>;
  try {
    parts = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (!NEEDED_PARTS.test(name)) return false;
        unpackedBytes += originalSize;
        if (unpackedBytes > MAX_UNPACKED_BYTES) throw new ImportError("This document is too large to import. Try pasting the text.");
        return true;
      },
    });
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError("This Word document couldn’t be read. It may be damaged. Try pasting the text.");
  }
  if (!parts["word/document.xml"]) throw new ImportError("This isn’t a Word document (.docx). Try pasting the text.");

  const names = Object.keys(parts).filter((name) => name.endsWith(".xml"));
  const headers = names.filter((name) => name.startsWith("word/header")).sort();
  const read = [...headers, "word/document.xml"].map((name) => {
    const targets = parts[name.replace("word/", "word/_rels/") + ".rels"];
    return readPart(strFromU8(parts[name]!), readLinkTargets(targets && strFromU8(targets)));
  });
  // First-page, odd and even headers often say the same thing.
  const texts = [...new Set(read.map(({ text }) => text.trim()).filter(Boolean))];
  return { text: texts.join("\n"), links: read.flatMap(({ links }) => links) };
}
