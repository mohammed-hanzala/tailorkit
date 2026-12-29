import type { SourceLink } from "./types.ts";

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE = /\+?\(?\d[\d\s().-]{7,}\d/;
const WEB = /(?:https?:\/\/|www\.)\S+|(?:linkedin|github|gitlab|behance|dribbble|medium)\.(?:com|net)\/\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|dev|io|me|net|org|app|co|uk)(?:\/\S*)?(?=$|\s)/i;
const CONTACT_LABEL = /^(?:phone|tel|telephone|mobile|cell|e-?mail|address|location|website|web|portfolio|linkedin|github)\b\s*[:.]?\s+|^[pemt]:\s+/i;
const PLACE = /^[\p{L} .'’-]+,\s*[\p{L} .'’-]+(?:,\s*[\p{L} .'’-]+)?(?:\s+\d{4,6}(?:-\d{4})?)?$/u;
const STREET = /^\d+\w?\s+\p{L}.*,/u;
/** Letters after a name, such as "PMP" or "RN". */
const CREDENTIALS = /,\s*(?:\p{Lu}[\p{L}.]{1,6})(?:,\s*\p{Lu}[\p{L}.]{1,6})*$/u;

const cleanName = (text: string) =>
  text
    .replace(/^name\s*:\s*/i, "")
    .replace(CREDENTIALS, "")
    // Some PDFs put a gap after a capital letter: "Y usuf".
    .replace(/(?<!\p{L})(\p{Lu}) (?=\p{Ll}{2})/gu, "$1");

interface Contact {
  text: string;
  url?: string;
}

const isDirect = (text: string) => EMAIL.test(text) || PHONE.test(text) || WEB.test(text);

const ALLOWED_LINK = /^(?:https?|mailto|tel):/i;

function findUrl(text: string, links: SourceLink[]): string | undefined {
  const link = links.find((candidate) => candidate.text === text || (candidate.text.length > 3 && text.includes(candidate.text)));
  if (link && ALLOWED_LINK.test(link.url) && URL.canParse(link.url)) return link.url;
  const email = EMAIL.exec(text)?.[0];
  if (email) return `mailto:${email}`;
  const web = WEB.exec(text)?.[0].replace(/[),.;]+$/, "");
  if (web) {
    const url = /^https?:/i.test(web) ? web : `https://${web}`;
    return URL.canParse(url) ? url : undefined;
  }
  const phone = PHONE.exec(text)?.[0];
  return phone && `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export interface Header {
  name: string;
  contacts: Contact[];
  /** Long text without a heading, which is nearly always a summary. */
  summary: string;
}

/** Labels in one line, such as "Email: … Tel: …", each start a new part. */
const splitParts = (line: string) =>
  line
    .replace(/\s+(?=(?:phone|tel|mobile|e-?mail|location|address|website)\s*:)/gi, "\t")
    .split(/\t|\s*[|•·●◦∙]\s*|\s+[–—-]\s+|;\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

/** Reads the top of a resume: the name, the contact details and sometimes a summary. */
export function readHeader(lines: string[], links: SourceLink[]): Header {
  let name = "";
  const contacts: Contact[] = [];
  const prose: string[] = [];

  for (const line of lines) {
    if (!line || /^(?:curriculum vitae|resume|résumé|cv)$/i.test(line)) continue;
    const isSentence = line.split(/\s+/).length >= 9 && /[.!?](?:\s|$)|,\s\p{Ll}/u.test(line) && !isDirect(line);
    if (isSentence) {
      prose.push(line);
      continue;
    }
    const parts = splitParts(line);
    const hasDirectContact = parts.some(isDirect);
    for (const part of parts) {
      const text = part.replace(CONTACT_LABEL, "").trim();
      const isLabelled = text !== part;
      if (!text || /^(?:cv|resume|curriculum vitae)$/i.test(text)) continue;
      const linked = links.some((link) => link.text === part || part.includes(link.text));
      if (!name && !isDirect(text) && !isLabelled && !/\d/.test(text)) {
        name = cleanName(text);
      } else if (isDirect(text) || isLabelled || linked || STREET.test(text) || PLACE.test(text)) {
        // "GitHub: ann" is clearer with its label; "Email: ann@example.com" isn't.
        const contact = isLabelled && !isDirect(text) && linked ? part : text;
        const url = findUrl(contact, links);
        contacts.push({ text: contact, ...(url && { url }) });
      } else if (hasDirectContact && parts.length > 2 && part !== parts[0]) {
        contacts.push({ text });
      }
    }
  }
  return { name, contacts, summary: prose.join(" ") };
}
