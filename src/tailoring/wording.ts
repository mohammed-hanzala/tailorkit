import { namePattern } from "../matching/skillNames.ts";
import { findSkill } from "../matching/skillCatalog.ts";
import type { Match } from "../matching/types.ts";

/** "Responsible for testing" becomes "Tested". Only verbs that claim exactly the same thing. */
const PAST_TENSE: Record<string, string> = {
  analyzing: "Analyzed", analysing: "Analysed", building: "Built", collecting: "Collected", creating: "Created",
  designing: "Designed", developing: "Developed", documenting: "Documented", editing: "Edited", handling: "Handled",
  helping: "Helped", maintaining: "Maintained", making: "Made", managing: "Managed", monitoring: "Monitored",
  organizing: "Organized", organising: "Organised", planning: "Planned", preparing: "Prepared", processing: "Processed",
  reporting: "Reported", researching: "Researched", reviewing: "Reviewed", running: "Ran", supporting: "Supported",
  teaching: "Taught", testing: "Tested", tracking: "Tracked", training: "Trained", updating: "Updated", writing: "Wrote",
};

const SHORTER: [RegExp, string][] = [
  [/\bin order to\b/gi, "to"],
  [/\bon a (daily|weekly|monthly) basis\b/gi, "$1"],
  [/\bdue to the fact that\b/gi, "because"],
  [/\bwith the help of\b/gi, "with"],
  [/\b(a wide variety of|a variety of|a wide range of|a range of)\b/gi, "various"],
  [/\butili[sz]ed\b/g, "used"],
  [/\butili[sz]ing\b/g, "using"],
  [/\b(successfully|effectively|basically|actually) /gi, ""],
];

/** Alias groups whose names aren't quite the same thing, so swapping one for another could mislead. */
const NOT_INTERCHANGEABLE = new Set(["CI/CD", "REST", "DSA", "Git", "Communication", "Serverless", "Cloud platforms", "Web accessibility", "Presentation skills", "Dashboards", "Data warehouse", "Software development", "Spring Boot", "Angular", "Svelte"]);

/** Uses the job's own name for a skill, such as "Kubernetes" for "K8s", because some filters are literal. */
function useJobsName(text: string, matches: Match[]): string {
  let result = text;
  for (const { anyOf, quote } of matches) {
    for (const wanted of anyOf) {
      const skill = findSkill(wanted);
      if (!skill || NOT_INTERCHANGEABLE.has(skill.name)) continue;
      const jobsName = skill.names.find((name) => namePattern(name).test(quote));
      if (!jobsName || namePattern(jobsName).test(result)) continue;
      const usedName = skill.names.find((name) => namePattern(name).test(result));
      if (usedName) result = result.replace(namePattern(usedName), jobsName);
    }
  }
  return result;
}

/** Suggests a tighter version of a line that says the same thing, or nothing if it's already fine. */
export function suggestWording(text: string, matches: Match[]): string | undefined {
  let result = text.replace(/^(?:was )?responsible for (\w+ing)\b/i, (whole, verb: string) => PAST_TENSE[verb.toLowerCase()] ?? whole);
  for (const [pattern, replacement] of SHORTER) result = result.replace(pattern, replacement);
  result = useJobsName(result, matches);
  result = result.charAt(0).toUpperCase() + result.slice(1);
  return result === text ? undefined : result;
}
