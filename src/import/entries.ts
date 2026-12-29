import { takeDates } from "./dates.ts";

/** A job, project or qualification: its heading lines, then what was done. */
export interface Entry {
  /** The heading lines, without the dates. */
  heads: string[];
  dates?: string;
  bullets: string[];
  /** Full sentences that weren't written as bullet points. */
  sentences: string[];
}

const isBullet = (line: string) => line.startsWith("• ");

/** A description rather than a heading: long, or ending like a sentence. */
function isSentence(line: string): boolean {
  if (line.includes("\t")) return false;
  const words = line.split(/\s+/).length;
  return words >= 5 && (/[^.][.!?]$/.test(line) || (words >= 10 && !takeDates(line).dates));
}

/** Splits a section into entries. A heading line after some description starts a new one. */
export function splitEntries(lines: string[]): Entry[] {
  const entries: Entry[] = [];
  let current: Entry | undefined;
  let isAfterBlank = false;

  const start = () => {
    current = { heads: [], bullets: [], sentences: [] };
    entries.push(current);
    return current;
  };

  for (const line of lines) {
    if (!line) {
      isAfterBlank = true;
      continue;
    }
    if (isBullet(line)) {
      (current ?? start()).bullets.push(line.slice(2));
    } else {
      const hasBody = current !== undefined && current.bullets.length + current.sentences.length > 0;
      const { dates, rest } = takeDates(line);
      if (current && current.bullets.length > 0 && !isAfterBlank && /^\p{Ll}/u.test(line)) {
        current.bullets.push(`${current.bullets.pop()} ${line}`);
      } else if (current && current.heads.length > 0 && isSentence(line)) {
        current.sentences.push(line);
      } else {
        const isNext = hasBody || (current?.dates && (dates || isAfterBlank));
        const entry: Entry = !current || isNext ? start() : current;
        if (dates) entry.dates = dates;
        if (rest) entry.heads.push(rest);
      }
    }
    isAfterBlank = false;
  }
  return entries;
}
