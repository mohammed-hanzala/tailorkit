import type { PdfInfo, PdfLine } from "../pdf/inspectPdf.ts";
import type { Profile } from "../profile/schema.ts";
import type { Bullet } from "../resume/schema.ts";
import type { PageLayout } from "../templates/template.ts";
import { SUMMARY_ID } from "./lines.ts";
import type { ReviewLine } from "./review.ts";

export interface Fit {
  fits: boolean;
  /** Lines of text past the end of the first page. */
  extraLines: number;
  /** One-line bullet points that could still be added. */
  freeLines: number;
  /** Lines whose last row holds only a word or two, so a small cut saves a whole row. */
  shortEndings: { id: string; ending: string }[];
}

const squeeze = (text: string) => text.replace(/\s+/g, "");
const SHORT_ENDING_WORDS = 2;

/** Finds the printed rows that make up a given text. */
function findRows(rows: PdfLine[], text: string): PdfLine[] {
  const target = squeeze(text);
  for (let start = 0; start < rows.length; start++) {
    let joined = "";
    for (let end = start; end < rows.length; end++) {
      joined += squeeze(rows[end]!.text).replace(end === start ? /^•/ : /^$/, "");
      if (joined === target) return rows.slice(start, end + 1);
      if (!target.startsWith(joined)) break;
    }
  }
  return [];
}

/** Reads how a finished PDF uses the page. */
export function measureFit(pdf: PdfInfo, layout: PageLayout, lines: ReviewLine[]): Fit {
  const firstPage = pdf.lines.filter(({ page }) => page === 1);
  const lastBaseline = Math.max(0, ...firstPage.map(({ baseline }) => baseline));
  const space = pdf.heightPt - layout.bottomMarginPt - layout.belowBaselinePt - lastBaseline;
  const extraLines = pdf.lines.length - firstPage.length;

  const shortEndings = lines.flatMap(({ id, isHidden, current }) => {
    const rows = isHidden ? [] : findRows(pdf.lines, current);
    const ending = rows.length > 1 ? rows.at(-1)!.text : "";
    return ending && ending.split(/\s+/).length <= SHORT_ENDING_WORDS ? [{ id, ending }] : [];
  });

  return {
    fits: pdf.pageCount === 1,
    extraLines,
    freeLines: extraLines > 0 ? 0 : Math.max(0, Math.floor(space / layout.bulletHeightPt)),
    shortEndings,
  };
}

/** Lists the lines to hide first: least relevant first, always leaving one per job. */
function leastRelevantFirst(lines: ReviewLine[]): string[] {
  const visible = lines.filter(({ isHidden, id }) => !isHidden && id !== SUMMARY_ID);
  const best = new Map<string, ReviewLine>();
  for (const line of visible) {
    if (line.section !== "Experience") continue;
    const current = best.get(line.entry!);
    if (!current || line.score > current.score) best.set(line.entry!, line);
  }
  const kept = new Set([...best.values()].map(({ id }) => id));
  return visible
    .filter(({ id }) => !kept.has(id))
    .map((line, index) => ({ ...line, index }))
    // On a tie, hide the later one, since people list their strongest points first.
    .sort((a, b) => a.score - b.score || b.index - a.index)
    .map(({ id }) => id);
}

/** The year a job ended, or undefined if its dates don't say. */
function endYear(dates = ""): number | undefined {
  if (/\b(present|current|now|today|ongoing)\b/i.test(dates)) return Infinity;
  const years = dates.match(/\b(?:19|20)\d{2}\b/g);
  return years ? Math.max(...years.map(Number)) : undefined;
}

/** Sorts jobs from oldest to newest. Unless all of them have a year, trusts that the newest is listed first. */
function oldestJobsFirst(jobs: Profile["experience"]): Profile["experience"] {
  const reversed = [...jobs].reverse();
  const years = new Map(jobs.map((job) => [job, endYear(job.dates)]));
  if ([...years.values()].includes(undefined)) return reversed;
  const yearOf = (job: Profile["experience"][number]) => years.get(job)!;
  return reversed.sort((a, b) => (yearOf(a) === yearOf(b) ? 0 : yearOf(a) - yearOf(b)));
}

/**
 * Lists the lines to hide first when there is no job to compare with. Extra bullet points go before
 * anything disappears completely: from older jobs, then projects, then the newest job. Every job keeps one.
 */
export function oldestExtrasFirst(profile: Profile, lines: ReviewLine[]): string[] {
  const visible = new Set(lines.filter(({ isHidden }) => !isHidden).map(({ id }) => id));
  // From the bottom up, since people list their strongest points first.
  const fromLast = (bullets: Bullet[]) => bullets.map(({ id }) => id).filter((id) => visible.has(id)).reverse();
  const extras = ({ bullets }: { bullets: Bullet[] }) => fromLast(bullets).slice(0, -1);

  const jobs = oldestJobsFirst(profile.experience);
  const projects = [...profile.projects].reverse();
  return [
    ...jobs.slice(0, -1).flatMap(extras),
    ...projects.flatMap(extras),
    ...jobs.slice(-1).flatMap(extras),
    ...fromLast(profile.achievements),
    ...fromLast(profile.certifications),
    ...projects.flatMap(({ bullets }) => fromLast(bullets).slice(-1)),
  ];
}

/**
 * Finds the fewest lines to hide, in the given order, so that everything fits on one page.
 * Returns undefined if hiding lines isn't enough.
 */
export async function fitToPage(
  lines: ReviewLine[],
  fitsWithHidden: (ids: string[]) => Promise<boolean>,
  order = leastRelevantFirst(lines),
): Promise<string[] | undefined> {
  if (await fitsWithHidden([])) return [];
  if (!(await fitsWithHidden(order))) return undefined;

  // Hiding more never makes it longer, so the smallest number that fits can be searched for.
  let tooFew = 0;
  let enough = order.length;
  while (enough - tooFew > 1) {
    const middle = Math.floor((tooFew + enough) / 2);
    if (await fitsWithHidden(order.slice(0, middle))) enough = middle;
    else tooFew = middle;
  }
  return order.slice(0, enough);
}
