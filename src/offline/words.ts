/** Words too common in job adverts and resumes to say anything about a match. */
const COMMON = new Set(
  `a about able across after all also an and any are as at be been being but by can could do each etc every for from
  full get good had has have helped high how i if in into is it its key least less level like looking make many may more most must
  new no not of on one or other our out over own part people per plus role skill skills so some strong such than that the
  their them these they this those through time to two three five under up use used using very was we were what when where which
  while who will with within work worked working would year years you your experience knowledge ability understanding team teams
  company job roles member members background similar related field subject confidence confident comfortable familiar`.split(/\s+/),
);

const SUFFIXES = ["ations", "ation", "ments", "ment", "ings", "ing", "ers", "er", "ors", "or", "ies", "ed", "es", "s", "e", "y"];

/** Cuts a word to a rough root, so "trained", "training" and "trainer" compare as equal. */
export function stem(word: string): string {
  const lower = word.toLowerCase();
  if (lower.startsWith("analy")) return "analy";
  const suffix = SUFFIXES.find((ending) => lower.endsWith(ending) && lower.length - ending.length >= 4);
  const root = suffix ? lower.slice(0, -suffix.length) : lower;
  return root.replace(/([^aeiou])\1$/, "$1");
}

/** The distinct roots of the words that carry meaning. */
export function meaningfulStems(text: string): Set<string> {
  const words = text.toLowerCase().match(/[\p{L}][\p{L}\p{N}+#]*/gu) ?? [];
  return new Set(words.filter((word) => word.length > 2 && !COMMON.has(word)).map(stem));
}
