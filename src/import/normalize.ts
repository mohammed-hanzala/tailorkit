/** Bullet characters, including the private ones Word's symbol fonts use. */
const BULLET = /^\s*(?:[•◦▪●○■□–—*➢➤✓✔►▸‣⁃∙·\uE000-\uF8FF-]|o(?=\s+\p{Lu}))\s+/u;

export const startsWithBullet = (line: string) => BULLET.test(line);

function normalizeLine(line: string): string {
  const cleaned = line
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "")
    .replace(/[\u00A0\u2000-\u200A\u202F\u3000]/g, " ")
    // Markdown, which chatbots and note apps use.
    .replace(/^\s*#{1,6}\s+/, "")
    .replace(/\*\*|__/g, "")
    .replace(BULLET, "• ")
    // Wide gaps in pasted text come from columns or tab stops.
    .replace(/ *\t[ \t]*| {3,}/g, (gap, offset: number) => (offset === 0 ? "" : "\t"))
    .replace(/ {2,}/g, " ")
    .trim();
  // "E X P E R I E N C E", a common heading style.
  return /^(\p{Lu} ){3,}\p{Lu}$/u.test(cleaned) ? cleaned.replace(/ /g, "") : cleaned;
}

/** Joins lines that were cut to a fixed width, as happens when copying from a PDF. */
function joinWrappedLines(lines: string[]): string[] {
  const width = Math.max(0, ...lines.map((line) => (line.includes("\t") ? 0 : line.length)));
  const result: string[] = [];
  let isPreviousWhole = true;
  for (const line of lines) {
    const previous = result.at(-1);
    const wouldNotFit = previous !== undefined && !isPreviousWhole;
    if (previous && line && wouldNotFit && !startsWithBullet(line) && !line.includes("\t")) {
      result[result.length - 1] = previous + (/\p{L}-$/u.test(previous) ? "" : " ") + line;
    } else {
      result.push(line);
    }
    // Only long lines were cut; short ones end where their writer ended them.
    isPreviousWhole = line.includes("\t") || line.length < 60 || line.length < width * 0.8 || /[.!?]$/.test(line);
  }
  return result;
}

/** Cleans up text from any source, so that the rules only have to know one form. */
export function normalizeText(text: string, { isWrapped = false } = {}): string {
  const lines = text.normalize("NFC").replace(/\r\n?|[\v\f\u2028\u2029]/g, "\n").split("\n").map(normalizeLine);
  return (isWrapped ? joinWrappedLines(lines) : lines)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
