import type { Profile } from "../profile/schema.ts";
import { mentionsSkill } from "../matching/skillNames.ts";
import { readHeader } from "./contacts.ts";
import { takeDates } from "./dates.ts";
import { splitEntries, type Entry } from "./entries.ts";
import { splitSections, type SectionName } from "./sections.ts";
import type { SourceText } from "./types.ts";

const newId = () => crypto.randomUUID();
const toBullets = (texts: string[]) => texts.map((text) => ({ id: newId(), text }));
const withoutBullet = (line: string) => line.replace(/^• /, "");

const ROLE =
  /\b(?:engineer|developer|manager|nurse|teacher|intern|assistant|analyst|lead|director|designer|administrator|coordinator|consultant|specialist|accountant|chef|cook|officer|associate|architect|technician|electrician|plumber|programmer|scientist|researcher|tutor|lecturer|professor|volunteer|president|captain|head|clerk|cashier|supervisor|writer|editor|founder|owner|trainee|apprentice|representative|executive|advisor|adviser|agent|driver|barista|waiter|waitress|receptionist|secretary|bookkeeper|buyer|recruiter|strategist|producer|therapist|pharmacist|doctor|paramedic|carer|mechanic|operator|member|contractor|freelancer?|partner|fellow|mentor|instructor|coach|librarian|photographer|journalist|marketer|principal|tester|worker|staff|ambassador|planner|controller|auditor|paralegal|solicitor|attorney|server|guard|cleaner|carpenter|builder|welder|machinist)s?\b/i;
const ORGANIZATION =
  /\b(?:ltd|limited|inc|llc|llp|plc|gmbh|corp|corporation|company|co|group|university|college|school|hospital|clinic|institute|academy|bank|council|foundation|association|agency|studios?|labs?|systems|solutions|services|technologies|media|authority|society|club|centre|center|library|church|trust|partners|industries|consulting)\b/i;
const SCHOOL = /\b(?:university|college|school|institute|academy|polytechnic|universit\p{L}+|hochschule|conservatory)\b/iu;
const SCORE = /\b(?:c?gpa|grade|percentage|score|marks)\b[:\s]*[\d.]+(?:\s*%|\s*\/\s*\d+(?:\.\d+)?)?|\b\d(?:\.\d+)?\s*\/\s*(?:4(?:\.0)?|5(?:\.0)?|10(?:\.0)?)\b|\b\d{2}(?:\.\d+)?%|\b(?:first|upper second|lower second|second|third)[- ]class(?: honou?rs)?\b|(?<![\d:])[12]:[12](?!\d)|\b(?:distinction|merit|summa cum laude|magna cum laude|cum laude)\b/i;
const TECHNOLOGIES = /^(?:technologies|tech stack|technology|tech|stack|built with|tools|tools used)\s*(?:used)?\s*[:–—-]\s*/i;

const clean = (text: string) => text.replace(/^[\s,;|·•–—-]+|[\s,;|·•–—-]+$/gu, "");
const splitStrongly = (line: string) => line.split(/\t|\s*[|•·]\s*|\s+[–—-]+\s+|\s+@\s+/).map(clean).filter(Boolean);

/** Splits at the first comma that isn't inside brackets. */
function splitAtComma(text: string): string[] {
  const index = text.search(/,(?![^(]*\))/);
  return index === -1 ? [text] : [clean(text.slice(0, index)), clean(text.slice(index + 1))];
}

/** Splits a list at commas and similar marks, except inside brackets. */
const splitList = (text: string) =>
  text
    .split(/[,;|•·\t](?![^(]*\))/)
    .map((item) => clean(item.trim().replace(/^and\s+/i, "")).replace(/([^.])\.$/, "$1"))
    .filter(Boolean);

/** A place at the end, such as ", Denver, CO". The profile has no field for it, so it goes with the description. */
const PLACE = /^(?:remote|hybrid|[\p{Lu}][\p{L} .'’-]+,\s*(?:\p{Lu}{2}|\p{Lu}[\p{L} ]+))$/u;

interface Head {
  role: string;
  organization?: string;
  rest: string[];
}

const roleScore = (text: string) => (ROLE.test(text) ? 2 : 0) - (ORGANIZATION.test(text) ? 1 : 0);

/** Works out which part of a job's heading is the role and which is the employer. */
function readJobHead(heads: string[]): Head {
  let lines = heads.map(splitStrongly);
  // One part in all: "Role, Employer" or "Role at Employer".
  if (lines.flat().length === 1) {
    const [only = ""] = lines.flat();
    const at = /^(.+?)\s+at\s+(\p{Lu}.*)$/u.exec(only);
    lines = [at ? [at[1]!, at[2]!] : splitAtComma(only)];
  }
  const parts = lines.flat();
  const places = parts.filter((part, index) => index > 0 && PLACE.test(part) && roleScore(part) <= 0);
  const candidates = parts.filter((part) => !places.includes(part)).slice(0, 2);
  const [first = "", second] = candidates;
  const isRoleSecond = second !== undefined && roleScore(second) > roleScore(first);
  const role = isRoleSecond ? second : first;
  let organization = isRoleSecond ? first : second;

  const rest = parts.filter((part) => part !== role && part !== organization);
  // "Brightwater Systems, Denver, CO": keep the employer, and put the place with the description.
  const [employer, place] = splitAtComma(organization ?? "");
  if (place && PLACE.test(place)) {
    organization = employer;
    rest.unshift(place);
  }
  return { role, ...(organization && { organization }), rest };
}

function toExperience(entries: Entry[]): Profile["experience"] {
  /** The employer whose name stood on its own above a job, which later jobs may share. */
  let sharedEmployer: string | undefined;
  return entries.map((entry) => {
    const head = readJobHead(entry.heads);
    if (entry.heads.length > 1) {
      sharedEmployer = splitStrongly(entry.heads[0]!).includes(head.role) ? undefined : head.organization;
    } else if (!head.organization && head.role && ROLE.test(head.role)) {
      head.organization = sharedEmployer;
    } else {
      sharedEmployer = undefined;
    }

    const { bullets, sentences } = entry;
    // One sentence introduces the job. Several, without any bullet points, are what was done.
    const isIntroduction = bullets.length > 0 || sentences.length === 1;
    const subtitle = [...head.rest, ...(isIntroduction ? sentences : [])].join(" · ");
    return {
      id: newId(),
      role: head.role,
      ...(head.organization && { organization: head.organization }),
      ...(entry.dates && { dates: entry.dates }),
      ...(subtitle && { subtitle }),
      bullets: toBullets(isIntroduction ? bullets : sentences),
    };
  });
}

const looksLikeTechnologies = (items: string[]) =>
  items.length > 0 && items.filter((item) => mentionsSkill(item, item) && item.split(" ").length <= 3).length === items.length;

function toProject(entry: Entry): Profile["projects"][number] {
  const [first = "", ...others] = entry.heads;
  let technologies: string[] = [];
  const takeTechnologies = (text: string) => {
    const items = splitList(text.replace(TECHNOLOGIES, ""));
    const isList = TECHNOLOGIES.test(text) || (looksLikeTechnologies(items) && technologies.length === 0);
    if (isList) technologies = [...technologies, ...items];
    return isList;
  };

  const bracketed = /^(.+?)\s*\(([^)]+)\)$/.exec(first);
  const colon = /^([^:]{2,60}):\s+(.+)$/.exec(first);
  const [name = "", ...parts] = bracketed ? [bracketed[1]!, bracketed[2]!] : colon ? [colon[1]!, colon[2]!] : splitStrongly(first);
  const descriptions = [...parts, ...others, ...entry.sentences].filter((text) => !takeTechnologies(text));
  const bullets = entry.bullets.filter((text) => !TECHNOLOGIES.test(text) || !takeTechnologies(text));
  return {
    id: newId(),
    // Projects have no field for dates, so they stay with the name.
    name: entry.dates ? `${name} (${entry.dates})` : name,
    technologies,
    bullets: toBullets([...descriptions, ...bullets]),
  };
}

function toProjects(lines: string[]): Profile["projects"] {
  const isAllBullets = lines.every((line) => !line || line.startsWith("• "));
  if (!isAllBullets) return splitEntries(lines).map(toProject);
  // "• Trip Planner: a shared calendar for…" is a project on each line.
  return lines.filter(Boolean).map((line) => {
    const [, name = withoutBullet(line), text] = /^• (.{2,60}?)(?::|\s[–—-])\s+(.+)$/.exec(line) ?? [];
    return { id: newId(), name, technologies: [], bullets: toBullets(text ? [text] : []) };
  });
}

function toEducation(lines: string[]): Profile["education"] {
  const items: { title?: string; school?: string; dates?: string; score?: string; rest: string[] }[] = [];
  for (const line of lines) {
    if (!line) continue;
    const { dates, rest: undated } = takeDates(withoutBullet(line));
    const score = SCORE.exec(undated)?.[0];
    const text = score ? undated.replace(score, "\t") : undated;
    const parts = splitStrongly(text.replace(/\(\s*\)/g, ""));

    // Separate "Degree, School" only at the comma right before the school.
    const pieces = parts.flatMap((part) => {
      const commaParts = part.split(/,\s+/);
      const school = commaParts.findIndex((piece) => SCHOOL.test(piece));
      if (commaParts.length === 1 || school === -1) return [part];
      return [commaParts.slice(0, school).join(", "), commaParts.slice(school).join(", ")].filter(Boolean);
    });
    const school = pieces.find((piece) => SCHOOL.test(piece));
    const others = pieces.filter((piece) => piece !== school && !(PLACE.test(piece) && pieces.length > 1));
    const places = pieces.filter((piece) => piece !== school && !others.includes(piece));
    const isDetail = line.startsWith("• ") || /^[^:]{3,30}:\s/.test(line);
    const title = isDetail ? undefined : others[0];

    let item = items.at(-1);
    const repeats = item && ((dates && item.dates) || (title && item.title) || (school && item.school));
    if (!item || (repeats && !isDetail)) {
      item = { rest: [] };
      items.push(item);
    }
    if (dates) item.dates ??= dates;
    if (title) item.title = title;
    if (school) item.school ??= school;
    if (score) item.score ??= score;
    item.rest.push(...places, ...(isDetail ? others : others.slice(1)));
  }
  return items.map(({ title, school, dates, score, rest }) => {
    const subtitle = [title ? school : undefined, ...rest].filter(Boolean).join(" · ");
    return {
      id: newId(),
      title: title ?? school ?? "",
      ...(subtitle && { subtitle }),
      ...(dates && { dates }),
      ...(score && { score }),
    };
  });
}

function toSkills(lines: string[], defaultCategory: string): Profile["skills"] {
  const groups: Profile["skills"] = [];
  const add = (category: string, skills: string[]) => {
    const group = groups.find((candidate) => candidate.category === category);
    if (group) group.skills.push(...skills);
    else groups.push({ id: newId(), category, skills });
  };
  let heading: string | undefined;
  const filled = lines.filter(Boolean);
  filled.forEach((line, index) => {
    const text = withoutBullet(line);
    const [, category, list] = /^([^:,]{2,40}):\s*(.*)$/.exec(text) ?? [];
    const next = filled[index + 1];
    const isHeading =
      !category && !line.startsWith("• ") && splitList(text).length === 1 && next !== undefined &&
      (next.startsWith("• ") || splitList(next).length > 1);
    if (isHeading || (category && !list)) heading = category ?? text;
    else if (category) add(category, splitList(list!));
    else add(heading ?? defaultCategory, splitList(text));
  });
  return groups;
}

const toItems = (lines: string[]) =>
  toBullets(lines.filter(Boolean).map((line) => withoutBullet(line).replace(/\t/g, " – ")));

/** Sorts a resume into a profile with rules alone. The user checks the result, so it only has to be close. */
export function sortResume({ text, links }: SourceText): Profile {
  const sections = splitSections(text);
  const linesOf = (name: SectionName) => sections.filter((section) => section.name === name).flatMap(({ lines }) => [...lines, ""]);

  const header = readHeader(linesOf("header"), links);
  const summary = [header.summary, ...linesOf("summary").map(withoutBullet)].filter(Boolean).join(" ").replace(/\t/g, " ");
  return {
    name: header.name,
    contacts: header.contacts.map((contact) => ({ id: newId(), ...contact })),
    ...(summary && { summary }),
    education: toEducation(linesOf("education")),
    skills: [...toSkills(linesOf("skills"), "Skills"), ...toSkills(linesOf("languages"), "Languages")],
    experience: sections.filter(({ name }) => name === "experience").flatMap(({ lines }) => toExperience(splitEntries(lines))),
    projects: toProjects(linesOf("projects")),
    certifications: toItems(linesOf("certifications")),
    achievements: toItems(linesOf("achievements")),
  };
}
