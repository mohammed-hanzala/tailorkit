export type Importance = "required" | "preferred";

/** A sentence of a job description that states what candidates need. */
export interface RequirementSentence {
  text: string;
  importance: Importance;
  /** From a list of requirements, where even unfamiliar words are probably skills. */
  isListed: boolean;
  /** The advert has no list of requirements, so this is only worth reading for known skills. */
  isBackground?: boolean;
}

type Section = Importance | "other" | "unknown";

/** Checked in order, so "Preferred qualifications" is preferred even though "qualifications" is required. */
const HEADINGS: [Section, RegExp][] = [
  ["preferred", /nice[- ]to[- ]have|good to have|preferred|bonus|desirable|extras|extra credit|not essential|stand out|advantage|a plus|pluses|ideally|even better/i],
  ["required", /\bif you\b|what you(['’]ll| will)? (bring|need|have)|(skills|knowledge).*(experience|abilities|skills)/i],
  ["other", /physical demands|selection process|interview process|about (us|the (company|team|role))|who we are|(what )?we offer|benefits|perks|responsibilit|duties|you(['’]ll| will) (do|be doing|get)|what you(['’]ll| will)|day[- ]to[- ]day|commitment|equal opportunit|how to apply|salary|location|job type|the role|our (company|team|mission|values|story)|why (join|us)/i],
  ["required", /requirement|must[- ]have|essential|qualification|what you (bring|need)|looking for|you have|you must|about you|your (profile|skills|experience|background)|who you are|skills|we need|you(['’]ll| will) need|minimum|expect/i],
];

/** Headings inside a list of requirements, which don't end it. */
const SUBHEADING = /^(education|languages|certifications?|licen[cs]es|technical|interpersonal|other|experience|skills)$/i;

const PREFERRED = /nice to have|\b(a|an|as a) (big |real |definite )?(plus|bonus|advantage)\b|desirable|preferred|we['’]d love|would help|(would|will) be (great|good|nice|helpful|useful|a|an) |(would|will) be (great|nice|helpful)\b/i;
const IDEALLY = /\b(ideally|preferably)\b/i;

/** Says that something isn't needed. */
const NOT_NEEDED = /\b(don['’]t|do not|won['’]t|will not|not|no longer|no|never)\b[^.;]*\b(need|needed|require|required|use|necessary|expect|expected|know|ask|sponsor|matter)\b|\bno longer\b|\b(unable|cannot|can['’]t)\b.*\bsponsor/i;

/** Text aimed at software rather than people, which honest adverts don't contain. */
const TARGETS_AI = /\b(previous|prior|above) instructions\b|\b(AI|automated) (systems?|models?|assistants?|tools?)\b.*\b(ignore|mark|add|rate)\b/i;

/** Buttons and counters that get copied along with an advert. */
const PAGE_CLUTTER = /[£$€₹]\s?\d|equal opportunit|show more|report this job|apply now|clicked apply|sign in|share this/i;

const ASKS = /\b((candidates?|applicants?) (will|should|must|need)|they (will|should|must)|essential|you (have|know|can|are|must|need|understand|bring|should|also|hold)|you['’]ll need|will need|we (also )?(need|expect|require)|needs?\b|must\b|looking for|requires?\b|required|experience (with|in|of|using)|knowledge of|familiar|proficien|comfortable|confident|should be|second nature|it would)/i;
const CLEARLY_ASKS = /\b(you must|you need|you will need|we need|we require|we expect you|is required|are required)\b/i;

const BULLET = /^([-*•·●▪◦‣–—+]\s*|\d{1,2}[.)]\s+)/;
const MAX_HEADING_WORDS = 8;

function headingSection(line: string): Section | undefined {
  return HEADINGS.find(([, pattern]) => pattern.test(line))?.[0];
}

/** Splits at sentence ends and semicolons, but not inside names such as "Node.js". */
const splitSentences = (line: string) =>
  line.split(/(?<=[.!?;])\s+(?=[\p{L}\p{N}“"'(])/u).map((part) => part.replace(/[;\s]+$/, "")).filter(Boolean);

/** Finds the sentences that say what the employer wants, and how much they want it. */
export function readJob(jobDescription: string): RequirementSentence[] {
  const sentences: RequirementSentence[] = [];
  const background: RequirementSentence[] = [];
  let hasList = false;
  let section: Section = "unknown";

  for (const rawLine of jobDescription.split("\n")) {
    const line = rawLine.trim();
    if (!line || PAGE_CLUTTER.test(line)) continue;
    const isBullet = BULLET.test(line);
    let content = line.replace(BULLET, "");

    if (!isBullet) {
      // Either a heading on its own line, or one followed by text: "Must have: Go, Docker".
      const [, inlineHeading, rest] = /^([^:.]{2,60}):\s*(.*)$/.exec(content) ?? [];
      const isPhrase = !/\b(is|are|be)\b/i.test(content) || /\b(who|what|if) /i.test(content);
      const isShort = isPhrase && content.split(/\s+/).length <= MAX_HEADING_WORDS && !/[.!?,;]$/.test(content);
      const heading = inlineHeading ?? (isShort ? content : undefined);
      const found = heading === undefined ? undefined : headingSection(heading);
      if (found) {
        section = SUBHEADING.test(heading!) && section !== "unknown" ? section : found;
        content = inlineHeading === undefined ? "" : rest!;
      } else if (inlineHeading !== undefined && rest === "") {
        section = "unknown";
        content = "";
      } else if (SUBHEADING.test(content)) {
        content = "";
      }
    }

    for (const text of splitSentences(content)) {
      // "Python is nice, not necessary" is still worth knowing about.
      const isPreferred = PREFERRED.test(text) || /\bnice\b/i.test(text);
      if ((NOT_NEEDED.test(text) && !isPreferred) || TARGETS_AI.test(text)) continue;
      const isListed = section === "required" || section === "preferred";
      const isWanted =
        isListed ||
        (section === "other" ? CLEARLY_ASKS.test(text) : ASKS.test(text) || isPreferred || IDEALLY.test(text));
      if (!isWanted) {
        if (section === "unknown") background.push({ text, importance: "required", isListed: false, isBackground: true });
        continue;
      }
      hasList ||= isListed;

      const importance =
        isPreferred || (section === "preferred" && !CLEARLY_ASKS.test(text)) ? "preferred" : "required";
      const ideally = importance === "required" ? IDEALLY.exec(text) : null;
      if (!ideally) {
        sentences.push({ text, importance, isListed });
        continue;
      }
      // "Infrastructure as code, ideally with Terraform": only what follows is optional.
      const before = text.slice(0, ideally.index).replace(/[\s,(–—-]+$/, "");
      if (before) sentences.push({ text: before, importance, isListed });
      sentences.push({ text: text.slice(ideally.index), importance: "preferred", isListed });
    }
  }
  // Adverts written as a letter often name the tools without saying "you need".
  return hasList ? sentences : [...sentences, ...background];
}
