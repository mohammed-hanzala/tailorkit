import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { z } from "zod";
import { MATCH_STATUSES } from "../src/matching/types.ts";
import { resumeToProfile, type Profile } from "../src/profile/schema.ts";
import { resumeSchema } from "../src/resume/schema.ts";

const FOLDER = join(import.meta.dirname, "cases");

const PROFILE_FILES = {
  maya: join(import.meta.dirname, "../samples/resume.json"),
  owen: join(import.meta.dirname, "profiles/owen.json"),
};

const labelSchema = z.object({
  /** "ignore" marks something reasonable people could include or leave out, so it isn't scored. */
  status: z.enum([...MATCH_STATUSES, "ignore"]),
  importance: z.enum(["required", "preferred", "any"]),
  /** Names a correct answer could use. For "Go or Java", either skill counts. */
  names: z.array(z.string().min(1)).min(1),
  quote: z.string().min(1),
});

/** One requirement a correct analysis should find. */
export type Label = z.infer<typeof labelSchema>;

export interface EvalCase {
  name: string;
  profile: Profile;
  jobDescription: string;
  labels: Label[];
}

const FORMAT = /^profile: (\w+)\s+=== JOB ===\n(.+)\n=== EXPECTED ===\n(.+)$/s;

export function parseCase(text: string): { profileName: string; jobDescription: string; labels: Label[] } {
  const [, profileName, job, expected] = FORMAT.exec(text.replaceAll("\r\n", "\n")) ?? [];
  if (!profileName || !job || !expected) throw new Error("Expected: profile, JOB, then EXPECTED.");
  const labels = expected.trim().split("\n").map((line) => {
    const [status, importance, names = "", quote] = line.split("|").map((part) => part.trim());
    return labelSchema.parse({
      status,
      importance,
      names: names.split(";").map((name) => name.trim()),
      quote,
    });
  });
  return { profileName, jobDescription: job.trim(), labels };
}

async function loadProfile(name: string): Promise<Profile> {
  const file = PROFILE_FILES[name as keyof typeof PROFILE_FILES];
  if (!file) throw new Error(`Unknown profile "${name}".`);
  return resumeToProfile(resumeSchema.parse(JSON.parse(await readFile(file, "utf8"))));
}

export async function loadCases(): Promise<EvalCase[]> {
  const files = (await readdir(FOLDER)).filter((file) => file.endsWith(".txt")).sort();
  return Promise.all(
    files.map(async (file) => {
      const name = basename(file, ".txt");
      try {
        const { profileName, ...rest } = parseCase(await readFile(join(FOLDER, file), "utf8"));
        return { name, profile: await loadProfile(profileName), ...rest };
      } catch (error) {
        throw new Error(`Can't read case ${name}`, { cause: error });
      }
    }),
  );
}
