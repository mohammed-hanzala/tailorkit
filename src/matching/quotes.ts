const EQUIVALENT_CHARACTERS = ["'‘’`", '"“”', "-‐‑–—"];

function toPattern(character: string): string {
  const group = EQUIVALENT_CHARACTERS.find((characters) => characters.includes(character));
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  return group ? `(?:${[...group].join("|")})` : escape(character);
}

/**
 * Finds a quote in the source and returns the source's own wording. Tolerates different
 * whitespace and quote or dash styles, but not different words. Returns undefined if it isn't there.
 */
export function findQuote(source: string, quote: string): string | undefined {
  const words = quote.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return undefined;
  const pattern = words.map((word) => [...word].map(toPattern).join("")).join("\\s+");
  // Must start and end on whole words, so "Go" isn't found inside "Google".
  const wholeWords = `(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`;
  return new RegExp(wholeWords, "u").exec(source)?.[0].replace(/\s+/g, " ");
}
