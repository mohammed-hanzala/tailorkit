/** A link found behind some text, such as a profile address behind the word "LinkedIn". */
export interface SourceLink {
  text: string;
  url: string;
}

/**
 * A resume as plain text, whatever file it came from: one line per paragraph, "• " before list items,
 * and a tab between parts of a line that sat apart on the page.
 */
export interface SourceText {
  text: string;
  links: SourceLink[];
}

/** A problem with the user's file or text, worded for the user. */
export class ImportError extends Error {}

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_TEXT_LENGTH = 60_000;
