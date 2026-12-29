const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|spring|summer|autumn|fall|winter)";
const YEAR = "(?:19|20)\\d{2}";
const DATE = `(?:${MONTH}\\.?,?\\s+(?:\\d{1,2},?\\s+)?${YEAR}|${MONTH}\\.?\\s*['’]\\d{2}|\\d{1,2}[/.]${YEAR}|${YEAR}[/.]\\d{1,2}|${YEAR})`;
const END = `(?:${DATE}|\\d{2}(?!\\d)|present|current|now|today|ongoing|date)`;
const DURATION = "\\d{1,2}\\+?\\s+(?:months?|years?|weeks?)";
const DATES = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:(?:expected|since|graduated|graduating|class of)\\s*:?\\s*)?(?:(?:${MONTH}\\s*[-–—]\\s*)?${DATE}(?:\\s*(?:[-–—]+|to|until)\\s*${END})?)(?![\\p{L}\\p{N}])`,
  "iu",
);
const ONLY_DURATION = new RegExp(`(?:^|[\\t(|])\\s*(${DURATION})\\s*(?=$|[\\t)|])`, "i");

/** Takes the dates out of a line, along with the brackets or separators that were around them. */
export function takeDates(line: string): { dates?: string; rest: string } {
  const match = DATES.exec(line);
  const duration = match ? null : ONLY_DURATION.exec(line);
  const dates = match?.[0] ?? duration?.[1];
  if (!dates) return { rest: line };
  const start = line.indexOf(dates, (match ?? duration)!.index);
  const before = line.slice(0, start).replace(/[\s([|,·•–—-]+$/u, "");
  const after = line.slice(start + dates.length).replace(/^[\s)\]|,·•–—:-]+/u, "");
  return { dates: dates.trim(), rest: [before, after].filter(Boolean).join("\t") };
}
