import { sql } from "drizzle-orm";
import {
  check,
  customType,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { Analysis } from "../matching/types.ts";
import type { Profile } from "../profile/schema.ts";
import type { Resume } from "../resume/schema.ts";
import type { Tailoring } from "../tailoring/types.ts";
import { DEFAULT_TEMPLATE_ID } from "../templates/catalog.ts";

/*
 * Every table except `users` has a `userId`, and rows refer to each other by (id, userId) together, so the
 * database itself rejects a row that points at another user's data.
 */

const bytea = customType<{ data: Uint8Array }>({ dataType: () => "bytea" });

const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
    /** Always lowercase. Guests have no email and no password. */
    email: text().unique(),
    passwordHash: text(),
    /** Password attempts since `attemptsSince`, to slow down guessing. A correct password resets it. */
    attempts: integer().notNull().default(0),
    attemptsSince: createdAt(),
    createdAt: createdAt(),
  },
  (table) => [check("users_email_and_password", sql`(${table.email} is null) = (${table.passwordHash} is null)`)],
);

export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text().primaryKey(),
    userId: text().notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.userId)],
);

export const profiles = pgTable("profiles", {
  id: id(),
  userId: text().notNull().unique(),
  data: jsonb().$type<Profile>().notNull(),
  /** Goes up on every save: detects conflicting edits and out-of-date matches. */
  version: integer().notNull().default(1),
  createdAt: createdAt(),
  updatedAt: createdAt(),
});

/** A resume tailored to a job, or the user's one general resume, which has no job to compare with. */
export type ApplicationKind = "job" | "general";

export const applications = pgTable(
  "applications",
  {
    id: id(),
    userId: text().notNull(),
    kind: text().$type<ApplicationKind>().notNull().default("job"),
    jobTitle: text().notNull(),
    company: text(),
    jobDescription: text().notNull(),
    analysis: jsonb().$type<Analysis>().notNull(),
    /** The user's decisions for this job. Empty until they make one. */
    tailoring: jsonb().$type<Partial<Tailoring>>().notNull().default({}),
    templateId: text().notNull().default(DEFAULT_TEMPLATE_ID),
    /** The profile version the analysis was based on. */
    profileVersion: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (table) => [
    unique().on(table.id, table.userId),
    index().on(table.userId, table.createdAt),
    uniqueIndex("applications_one_general_per_user").on(table.userId).where(sql`${table.kind} = 'general'`),
  ],
);

/** Exactly what was sent to a company. Rows are never updated. */
export const snapshots = pgTable(
  "snapshots",
  {
    id: id(),
    userId: text().notNull(),
    applicationId: uuid().notNull(),
    resume: jsonb().$type<Resume>().notNull(),
    templateId: text().notNull(),
    templateVersion: integer().notNull(),
    pdf: bytea().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.applicationId, table.userId],
      foreignColumns: [applications.id, applications.userId],
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
    index().on(table.userId, table.createdAt),
  ],
);
