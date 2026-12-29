import { readFile } from "node:fs/promises";
import { compareLayout } from "../src/pdf/compareLayout.ts";
import { inspectPdf } from "../src/pdf/inspectPdf.ts";

const [referencePath = "tests/fixtures/classic-reference.pdf", actualPath = "output/resume.pdf"] =
  process.argv.slice(2);

const { matched, missing, extra } = compareLayout(
  await inspectPdf(await readFile(referencePath)),
  await inspectPdf(await readFile(actualPath)),
);

console.log("Differences in pt (actual minus reference)\n");
console.log("  left  right    gap  line");
for (const { text, left, right, gap } of matched) {
  const numbers = [left, right, gap].map((value) => value.toFixed(2).padStart(6)).join(" ");
  console.log(`${numbers}  ${text.slice(0, 70)}`);
}
console.log(`\nMatched: ${matched.length}`);
console.log(`Only in reference: ${JSON.stringify(missing)}`);
console.log(`Only in actual: ${JSON.stringify(extra)}`);
