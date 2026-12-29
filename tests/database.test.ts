import { Column, eq, getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createSession } from "../src/auth/sessions.ts";
import {
  changeApplication,
  createApplication,
  deleteApplication,
  findApplication,
  listApplications,
  openGeneralResume,
  updateAnalysis,
} from "../src/db/applications.ts";
import { openLocalDatabase, type Database } from "../src/db/client.ts";
import { addProfileSkill, findProfile, saveProfile } from "../src/db/profiles.ts";
import * as schema from "../src/db/schema.ts";
import { snapshots } from "../src/db/schema.ts";
import { deleteAccount, deleteProfileData } from "../src/db/userData.ts";
import { countVersions, deleteVersion, findVersionPdf, listVersions, saveVersion } from "../src/db/versions.ts";
import { emptyProfile } from "../src/profile/schema.ts";

let db: Database;
const profile = { ...emptyProfile, name: "Ada" };
const analysis = { provider: "fake", matches: [], unverifiedCount: 0 };
const application = {
  jobTitle: "Engineer",
  company: null,
  jobDescription: "Text",
  analysis,
  profileVersion: 1,
};

// Starting Postgres is slow, so tests share one database and each uses its own pair of users.
beforeAll(async () => {
  db = await openLocalDatabase();
}, 60_000);

let testNumber = 0;
let ann: string;
let bob: string;

beforeEach(() => {
  testNumber++;
  ann = `ann-${testNumber}`;
  bob = `bob-${testNumber}`;
});

test("saves a profile and raises its version", async () => {
  expect(await findProfile(db, ann)).toBeUndefined();
  expect(await saveProfile(db, ann, profile, 0)).toBe(1);
  expect(await saveProfile(db, ann, { ...profile, name: "Grace" }, 1)).toBe(2);
  expect(await findProfile(db, ann)).toEqual({ data: { ...profile, name: "Grace" }, version: 2 });
});

test("rejects a save based on an old version", async () => {
  await saveProfile(db, ann, profile, 0);
  await saveProfile(db, ann, profile, 1);
  expect(await saveProfile(db, ann, { ...profile, name: "Old tab" }, 1)).toBeUndefined();
  expect(await saveProfile(db, ann, { ...profile, name: "Old tab" }, 0)).toBeUndefined();
  expect((await findProfile(db, ann))!.data.name).toBe("Ada");
});

test("keeps each user's data separate", async () => {
  await saveProfile(db, ann, profile, 0);
  const id = await createApplication(db, ann, application);

  expect(await findProfile(db, bob)).toBeUndefined();
  expect(await listApplications(db, bob)).toEqual([]);
  expect(await findApplication(db, bob, id)).toBeUndefined();

  await updateAnalysis(db, bob, id, { ...analysis, provider: "changed by bob" }, 9);
  expect(await findApplication(db, ann, id)).toMatchObject({ analysis, profileVersion: 1 });
});

test("each user has one general resume, however often it's opened", async () => {
  const open = (userId: string) => openGeneralResume(db, userId, 1);
  const ids = [...(await Promise.all([open(ann), open(ann)])), await open(ann)];
  expect(new Set(ids).size).toBe(1);
  expect(await open(bob)).not.toBe(ids[0]);
  expect(await findApplication(db, ann, ids[0]!)).toMatchObject({ kind: "general", jobDescription: "" });

  // It doesn't get in the way of applications for jobs.
  await createApplication(db, ann, application);
  await createApplication(db, ann, application);
  expect((await listApplications(db, ann)).map(({ kind }) => kind).sort()).toEqual(["general", "job", "job"]);

  await deleteApplication(db, ann, ids[0]!);
  expect(await open(ann)).not.toBe(ids[0]);
});

test("saves decisions without losing quick changes, and only for the owner", async () => {
  const id = await createApplication(db, ann, application);
  const hide = (userId: string, line: string) =>
    changeApplication(db, userId, id, ({ tailoring }) => ({
      tailoring: { ...tailoring, hidden: [...tailoring.hidden, line] },
    }));

  expect(await Promise.all([hide(ann, "a"), hide(ann, "b")])).toEqual([true, true]);
  expect(await hide(bob, "c")).toBe(false);
  const saved = await findApplication(db, ann, id);
  expect(saved!.tailoring).toMatchObject({ hidden: ["a", "b"], answers: {}, edits: {} });
});

describe("saved versions", () => {
  const content = { resume: { ...profile }, templateId: "classic", templateVersion: 1 };
  const pdf = new Uint8Array([1, 2, 3]);
  let id: string;

  beforeEach(async () => {
    id = await createApplication(db, ann, application);
  });

  test("keep the original PDF and are listed newest first", async () => {
    const first = (await saveVersion(db, ann, id, content, pdf))!;
    const changed = { ...content, resume: { ...profile, name: "Grace" } };
    const second = await saveVersion(db, ann, id, changed, new Uint8Array([4]));

    expect(await listVersions(db, ann, id, changed)).toMatchObject([
      { id: second, isCurrent: true },
      { id: first, isCurrent: false },
    ]);
    expect([...(await findVersionPdf(db, ann, id, first))!]).toEqual([1, 2, 3]);
  });

  test("aren't repeated when nothing changed, even for two downloads at once", async () => {
    const save = () => saveVersion(db, ann, id, content, pdf);
    const ids = [...(await Promise.all([save(), save()])), await save()];
    expect(new Set(ids).size).toBe(1);

    expect(await saveVersion(db, ann, id, { ...content, templateVersion: 2 }, pdf)).not.toBe(ids[0]);
    // Going back to an earlier resume is a new entry in the history.
    expect(await save()).not.toBe(ids[0]);
    expect(await listVersions(db, ann, id, content)).toHaveLength(3);
  });

  test("belong to one user and one application", async () => {
    const version = (await saveVersion(db, ann, id, content, pdf))!;
    const other = await createApplication(db, ann, application);

    expect(await saveVersion(db, bob, id, content, pdf)).toBeUndefined();
    expect(await listVersions(db, bob, id, content)).toEqual([]);
    expect(await findVersionPdf(db, bob, id, version)).toBeUndefined();
    expect(await findVersionPdf(db, ann, other, version)).toBeUndefined();
    await expect(
      db.insert(snapshots).values({ ...content, applicationId: id, pdf, userId: bob }),
    ).rejects.toThrow();

    await deleteVersion(db, bob, id, version);
    expect(await findVersionPdf(db, ann, id, version)).toBeDefined();
    await deleteVersion(db, ann, id, version);
    expect(await findVersionPdf(db, ann, id, version)).toBeUndefined();
  });
});

describe("deleting data", () => {
  const content = { resume: { ...profile }, templateId: "classic", templateVersion: 1 };
  const save = (userId: string, id: string) => saveVersion(db, userId, id, content, new Uint8Array([1]));

  test("deletes an application with its versions, and nothing else", async () => {
    await saveProfile(db, ann, profile, 0);
    const id = await createApplication(db, ann, application);
    const other = await createApplication(db, ann, application);
    await save(ann, id);
    await save(ann, other);

    await deleteApplication(db, bob, id);
    expect(await countVersions(db, ann)).toEqual(new Map([[id, 1], [other, 1]]));

    await deleteApplication(db, ann, id);
    expect(await findApplication(db, ann, id)).toBeUndefined();
    expect(await countVersions(db, ann)).toEqual(new Map([[other, 1]]));
    expect(await findProfile(db, ann)).toBeDefined();
  });

  test("starting over deletes the profile and what was made with it, but not the account or other users", async () => {
    for (const user of [ann, bob]) {
      await db.insert(schema.users).values({ id: user });
      await createSession(db, user);
      await saveProfile(db, user, profile, 0);
      await save(user, await openGeneralResume(db, user, 1));
    }
    await deleteProfileData(db, ann);
    expect(await findProfile(db, ann)).toBeUndefined();
    expect(await listApplications(db, ann)).toEqual([]);
    expect((await countVersions(db, ann)).size).toBe(0);
    expect(await db.$count(schema.users, eq(schema.users.id, ann))).toBe(1);
    expect(await db.$count(schema.sessions, eq(schema.sessions.userId, ann))).toBe(1);
    expect(await findProfile(db, bob)).toBeDefined();
    expect((await countVersions(db, bob)).size).toBe(1);
  });

  test("deleting an account clears the user from every table, and nobody else", async () => {
    // Read from the schema, so that a table added later can't be forgotten.
    const tables = Object.values(schema).filter((value) => is(value, PgTable)) as (typeof schema.sessions)[];
    const countRows = async (userId: string) =>
      Object.fromEntries(
        await Promise.all(
          tables.map(async (table) => {
            const owner = is(table.userId, Column) ? table.userId : schema.users.id;
            return [getTableName(table), await db.$count(table, eq(owner, userId))];
          }),
        ),
      );
    for (const user of [ann, bob]) {
      await db.insert(schema.users).values({ id: user, email: `${user}@example.com`, passwordHash: "unused" });
      await createSession(db, user);
      await saveProfile(db, user, profile, 0);
      await save(user, await createApplication(db, user, application));
    }

    await deleteAccount(db, ann);
    expect(await countRows(ann)).toEqual({ users: 0, sessions: 0, profiles: 0, applications: 0, snapshots: 0 });
    expect(await countRows(bob)).toEqual({ users: 1, sessions: 1, profiles: 1, applications: 1, snapshots: 1 });
  });
});

describe("adding a skill to the profile", () => {
  const kafka = { skill: "Kafka", category: "Tools" };

  test("raises the version only when something changed", async () => {
    expect(await addProfileSkill(db, ann, kafka)).toBeUndefined();
    await saveProfile(db, ann, profile, 0);

    expect(await addProfileSkill(db, ann, kafka)).toEqual({ before: 1, after: 2 });
    expect(await addProfileSkill(db, ann, kafka)).toEqual({ before: 2, after: 2 });
    expect((await findProfile(db, ann))!.data.skills).toMatchObject([{ category: "Tools", skills: ["Kafka"] }]);
  });

  test("makes an older open editor reload instead of overwriting it", async () => {
    await saveProfile(db, ann, profile, 0);
    await addProfileSkill(db, ann, kafka);
    expect(await saveProfile(db, ann, profile, 1)).toBeUndefined();
  });

  test("keeps both of two skills added at once", async () => {
    await saveProfile(db, ann, profile, 0);
    await Promise.all([addProfileSkill(db, ann, kafka), addProfileSkill(db, ann, { ...kafka, skill: "Redis" })]);
    expect((await findProfile(db, ann))!.data.skills[0]!.skills.sort()).toEqual(["Kafka", "Redis"]);
  });
});
