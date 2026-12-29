import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { findApplication } from "../src/db/applications.ts";
import { findProfile } from "../src/db/profiles.ts";
import { emptyProfile } from "../src/profile/schema.ts";
import { emptyTailoring } from "../src/tailoring/types.ts";

/** Copies the migrations as they were when only the first one existed. */
async function firstMigrationOnly(): Promise<string> {
  const folder = await mkdtemp(path.join(tmpdir(), "tailorkit-migrations-"));
  await cp("drizzle", folder, { recursive: true });
  const journalFile = path.join(folder, "meta", "_journal.json");
  const journal = JSON.parse(await readFile(journalFile, "utf8"));
  await writeFile(journalFile, JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }));
  return folder;
}

test("updating a Phase 2 database keeps its profile and applications", async () => {
  const db = drizzle({ client: await PGlite.create(), casing: "snake_case" });
  const oldMigrations = await firstMigrationOnly();
  try {
    await migrate(db, { migrationsFolder: oldMigrations });
  } finally {
    await rm(oldMigrations, { recursive: true });
  }

  const profile = { ...emptyProfile, name: "Ada" };
  const analysis = { provider: "demo", matches: [], unverifiedCount: 0 };
  await db.execute(sql`insert into profiles (user_id, data) values ('ann', ${JSON.stringify(profile)}::jsonb)`);
  const { rows } = await db.execute<{ id: string }>(sql`
    insert into applications (user_id, job_title, job_description, analysis, profile_version)
    values ('ann', 'Engineer', 'Text', ${JSON.stringify(analysis)}::jsonb, 1) returning id`);

  await migrate(db, { migrationsFolder: "drizzle" });

  expect((await findProfile(db, "ann"))!.data).toEqual(profile);
  expect(await findApplication(db, "ann", rows[0]!.id)).toMatchObject({
    jobTitle: "Engineer",
    kind: "job",
    analysis,
    tailoring: emptyTailoring,
  });
});
