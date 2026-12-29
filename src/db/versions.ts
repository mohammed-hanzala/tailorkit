import { and, count, desc, eq, sql } from "drizzle-orm";
import type { Resume } from "../resume/schema.ts";
import type { Database } from "./client.ts";
import { applications, snapshots } from "./schema.ts";

/** What a version is made from. The same content always gives the same PDF. */
export interface VersionContent {
  resume: Resume;
  templateId: string;
  templateVersion: number;
}

export interface VersionSummary {
  id: string;
  createdAt: Date;
  /** It has the same content as the resume it was compared with. */
  isCurrent: boolean;
}

const ofApplication = (userId: string, applicationId: string) =>
  and(eq(snapshots.userId, userId), eq(snapshots.applicationId, applicationId));

const ownedBy = (userId: string, applicationId: string, id: string) =>
  and(ofApplication(userId, applicationId), eq(snapshots.id, id));

// Postgres compares the content, so the order of keys doesn't matter.
const hasContent = ({ resume, templateId, templateVersion }: VersionContent) =>
  sql<boolean>`(${snapshots.resume} = ${JSON.stringify(resume)}::jsonb
    and ${snapshots.templateId} = ${templateId}
    and ${snapshots.templateVersion} = ${templateVersion}::integer)`;

/** Lists an application's versions, newest first, and which ones match the current resume. */
export async function listVersions(
  db: Database,
  userId: string,
  applicationId: string,
  current: VersionContent,
): Promise<VersionSummary[]> {
  return db
    .select({ id: snapshots.id, createdAt: snapshots.createdAt, isCurrent: hasContent(current) })
    .from(snapshots)
    .where(ofApplication(userId, applicationId))
    .orderBy(desc(snapshots.createdAt));
}

/**
 * Saves a version and returns its ID. If nothing changed since the newest one, returns that instead.
 * Returns undefined if the application doesn't exist.
 */
export async function saveVersion(
  db: Database,
  userId: string,
  applicationId: string,
  content: VersionContent,
  pdf: Uint8Array,
): Promise<string | undefined> {
  return db.transaction(async (transaction) => {
    // Locking the application stops two downloads at once from saving the same version twice.
    const [application] = await transaction
      .select({ id: applications.id })
      .from(applications)
      .where(and(eq(applications.id, applicationId), eq(applications.userId, userId)))
      .for("update");
    if (!application) return undefined;

    const [newest] = await listVersions(transaction, userId, applicationId, content);
    if (newest?.isCurrent) return newest.id;

    const [saved] = await transaction
      .insert(snapshots)
      // The default time is when the transaction began, which can be before an earlier version was saved.
      .values({ ...content, userId, applicationId, pdf, createdAt: sql`clock_timestamp()` })
      .returning({ id: snapshots.id });
    return saved!.id;
  });
}

export async function findVersionPdf(
  db: Database,
  userId: string,
  applicationId: string,
  id: string,
): Promise<Uint8Array | undefined> {
  const [row] = await db
    .select({ pdf: snapshots.pdf })
    .from(snapshots)
    .where(ownedBy(userId, applicationId, id));
  return row?.pdf;
}

export async function deleteVersion(db: Database, userId: string, applicationId: string, id: string): Promise<void> {
  await db.delete(snapshots).where(ownedBy(userId, applicationId, id));
}

/** The number of saved versions of each application that has any. */
export async function countVersions(db: Database, userId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ id: snapshots.applicationId, versions: count() })
    .from(snapshots)
    .where(eq(snapshots.userId, userId))
    .groupBy(snapshots.applicationId);
  return new Map(rows.map(({ id, versions }) => [id, versions]));
}
