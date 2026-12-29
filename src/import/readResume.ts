import type { Profile } from "../profile/schema.ts";
import { normalizeText } from "./normalize.ts";
import { readDocx } from "./readDocx.ts";
import { readPdf } from "./readPdf.ts";
import { sortResume } from "./sortResume.ts";
import { ImportError, MAX_FILE_BYTES, MAX_TEXT_LENGTH, type SourceText } from "./types.ts";

export interface ImportedResume {
  /** The cleaned-up text, one line per paragraph. */
  text: string;
  profile: Profile;
}

const startsWith = (bytes: Uint8Array, signature: number[]) => signature.every((byte, index) => bytes[index] === byte);

/** Goes by the content, since a file's name can say anything. */
async function readFile(bytes: Uint8Array): Promise<SourceText> {
  if (bytes.length > MAX_FILE_BYTES) throw new ImportError("This file is larger than 5 MB. Try pasting the text.");
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return readPdf(bytes);
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return readDocx(bytes);
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) {
    throw new ImportError("This is an old or password-protected Word file. Save it as a normal .docx, or paste the text.");
  }
  throw new ImportError("Choose a PDF or a Word document (.docx).");
}

const MIN_LETTERS = 40;

function sort({ text, links }: SourceText): ImportedResume {
  if (text.length > MAX_TEXT_LENGTH) throw new ImportError("This is too long for a resume. Paste only the resume’s text.");
  return { text, profile: sortResume({ text, links }) };
}

export async function importFile(bytes: Uint8Array): Promise<ImportedResume> {
  const source = await readFile(bytes);
  const text = normalizeText(source.text);
  if ((text.match(/\p{L}/gu)?.length ?? 0) < MIN_LETTERS) {
    throw new ImportError("There’s no text in this file. It may be a scan or a picture. Paste the text instead.");
  }
  return sort({ text, links: source.links });
}

export function importText(pasted: string): ImportedResume {
  const text = normalizeText(pasted, { isWrapped: true });
  if (!text) throw new ImportError("Paste your resume’s text first.");
  return sort({ text, links: [] });
}
