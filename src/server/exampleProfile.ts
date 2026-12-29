import { readFile } from "node:fs/promises";
import { resumeToProfile, type Profile } from "../profile/schema.ts";
import { resumeSchema } from "../resume/schema.ts";

let example: Promise<Profile> | undefined;

/** A made-up profile for trying the app out. */
export function loadExampleProfile(): Promise<Profile> {
  example ??= readFile("samples/resume.json", "utf8").then((json) => resumeToProfile(resumeSchema.parse(JSON.parse(json))));
  return example;
}
