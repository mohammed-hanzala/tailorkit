import { and, desc, eq } from "drizzle-orm";
import { analysisSchema, type Analysis } from "../matching/types.ts";
import { tailoringSchema, type Tailoring } from "../tailoring/types.ts";
import { DEFAULT_TEMPLATE_ID } from "../templates/catalog.ts";
import type { Database } from "./client.ts";
import { applications } from "./schema.ts";

export type Application = Omit<typeof applications.$inferSelect, "tailoring"> & { tailoring: Tailoring };
type NewApplication = Pick<
  Application,
  "jobTitle" | "company" | "jobDescription" | "analysis" | "profileVersion"
>;

const ownedBy = (userId: string, id: string) =>
  and(eq(applications.id, id), eq(applications.userId, userId));

function parseRow(row: typeof applications.$inferSelect): Application {
  return {
    ...row,
    analysis: analysisSchema.parse(row.analysis),
    tailoring: tailoringSchema.parse(row.tailoring),
  };
}

export async function listApplications(
  db: Database,
  userId: string,
): Promise<(typeof applications.$inferSelect)[]> {
  return db
    .select()
    .from(applications)
    .where(eq(applications.userId, userId))
    .orderBy(desc(applications.createdAt));
}

export async function findApplication(
  db: Database,
  userId: string,
  id: string,
): Promise<Application | undefined> {
  const [row] = await db.select().from(applications).where(ownedBy(userId, id));
  return row && parseRow(row);
}

/** The template of the user's newest application, which is probably the one they like. */
export async function findLatestTemplateId(db: Database, userId: string): Promise<string> {
  const [latest] = await db
    .select({ templateId: applications.templateId })
    .from(applications)
    .where(eq(applications.userId, userId))
    .orderBy(desc(applications.createdAt))
    .limit(1);
  return latest?.templateId ?? DEFAULT_TEMPLATE_ID;
}

export async function createApplication(
  db: Database,
  userId: string,
  values: NewApplication,
): Promise<string> {
  const templateId = await findLatestTemplateId(db, userId);
  const [row] = await db
    .insert(applications)
    .values({ ...values, userId, templateId })
    .returning({ id: applications.id });
  return row!.id;
}

/** Returns the ID of the user's general resume, creating it the first time. */
export async function openGeneralResume(db: Database, userId: string, profileVersion: number): Promise<string> {
  const templateId = await findLatestTemplateId(db, userId);
  await db
    .insert(applications)
    .values({
      userId,
      kind: "general",
      jobTitle: "General resume",
      jobDescription: "",
      analysis: { provider: "none", matches: [], unverifiedCount: 0 },
      profileVersion,
      templateId,
    })
    // The database allows one per user, so a second click finds the first one.
    .onConflictDoNothing();
  const [row] = await db
    .select({ id: applications.id })
    .from(applications)
    .where(and(eq(applications.userId, userId), eq(applications.kind, "general")));
  return row!.id;
}

export async function updateAnalysis(
  db: Database,
  userId: string,
  id: string,
  analysis: Analysis,
  profileVersion: number,
): Promise<void> {
  await db
    .update(applications)
    .set({ analysis, profileVersion, updatedAt: new Date() })
    .where(ownedBy(userId, id));
}

/**
 * Changes an application based on its current state. The row is locked while `change` runs, so quick
 * clicks can't overwrite each other. Returns false if the application doesn't exist.
 */
export async function changeApplication(
  db: Database,
  userId: string,
  id: string,
  change: (application: Application) => Partial<Pick<Application, "analysis" | "tailoring" | "profileVersion" | "templateId">>,
): Promise<boolean> {
  return db.transaction(async (transaction) => {
    const [row] = await transaction.select().from(applications).where(ownedBy(userId, id)).for("update");
    if (!row) return false;
    await transaction
      .update(applications)
      .set({ ...change(parseRow(row)), updatedAt: new Date() })
      .where(ownedBy(userId, id));
    return true;
  });
}

/** Deletes an application. The database deletes its saved versions with it. */
export async function deleteApplication(db: Database, userId: string, id: string): Promise<void> {
  await db.delete(applications).where(ownedBy(userId, id));
}
