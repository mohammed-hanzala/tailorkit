export type SectionName =
  | "header" | "summary" | "education" | "skills" | "languages" | "experience" | "projects"
  | "certifications" | "achievements"
  /** Sections the profile has no place for, such as hobbies and references. */
  | "other";

const HEADINGS: [SectionName, string][] = [
  ["summary", "summary|profile|about|about me|objective|personal statement|overview|introduction|bio"],
  ["experience", "experience|employment|employment history|work history|career history|job history|internships|internship|volunteering|volunteer work|positions of responsibility|leadership|work|work placements"],
  ["education", "education|academic background|academic history|academics|qualifications|education and training|education and qualifications|academic qualifications"],
  ["skills", "skills|competencies|core competencies|key strengths|strengths|areas of expertise|expertise|technologies|tools|tools and technologies|skills and tools|skills and technologies|tech stack|technical proficiencies|proficiencies|software|technical expertise|skills and expertise|skills summary|skills and abilities"],
  ["languages", "languages|spoken languages|language skills"],
  ["projects", "projects|open source|portfolio|side projects|open source contributions|projects and open source"],
  ["certifications", "certifications|certificates|licenses|licences|licenses and certifications|licences and certifications|certifications and licenses|courses|training|professional development|certifications and training|courses and certifications"],
  ["achievements", "achievements|awards|honors|honours|accomplishments|awards and honors|honors and awards|awards and honours|honours and awards|awards and achievements|achievements and awards|publications|extracurricular activities|activities|extracurriculars|leadership and activities"],
  ["other", "interests|hobbies|hobbies and interests|interests and hobbies|references|referees|additional information|other|personal details|personal information|declaration|contact|contact details|contact information"],
];

/** "Professional Experience" means the same as "Experience". */
const QUALIFIERS =
  /^(?:my|professional|work|relevant|career|key|core|technical|selected|personal|academic|clinical|teaching|research|industry|other|additional|notable|recent|volunteer|executive|main|primary|industrial|practical|related|programming|digital|computer|it|soft|transferable)\s+/;

const names = new Map(HEADINGS.flatMap(([section, headings]) => headings.split("|").map((heading) => [heading, section])));

/** Recognizes a section heading, whatever its capitals and punctuation. */
export function findSection(line: string): SectionName | undefined {
  if (line.length > 45 || line.startsWith("•") || line.includes("\t")) return undefined;
  let heading = line.toLowerCase().replace(/\s*[&/+]\s*/g, " and ").replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim();
  while (heading) {
    const section = names.get(heading);
    if (section) return section;
    const shorter = heading.replace(QUALIFIERS, "");
    if (shorter === heading) return undefined;
    heading = shorter;
  }
  return undefined;
}

export interface Section {
  name: SectionName;
  lines: string[];
}

/** Splits a resume at its headings. The part before the first one is the header. */
export function splitSections(text: string): Section[] {
  const sections: Section[] = [{ name: "header", lines: [] }];
  for (const line of text.split("\n")) {
    const current = sections.at(-1)!;
    const name = findSection(line);
    // "Languages" can also be a group of skills, written "Languages:" with the list on the next line.
    const isSkillGroup = current.name === "skills" && name === "languages" && line.endsWith(":");
    const inline = /^(summary|profile|objective|skills|technical skills)\s*:\s*(.+)$/i.exec(line);
    if (name && !isSkillGroup) sections.push({ name, lines: [] });
    else if (inline && current.name !== "skills") {
      sections.push({ name: findSection(inline[1]!)!, lines: [inline[2]!] });
    } else current.lines.push(line);
  }
  return sections;
}
