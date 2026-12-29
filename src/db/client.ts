import { mkdir } from "node:fs/promises";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

export type Database = PgDatabase<PgQueryResultHKT>;

const MIGRATIONS = { migrationsFolder: "./drizzle" };
const CASING = { casing: "snake_case" } as const;

/** Opens Postgres in this process. Without a folder, data is kept in memory only. */
export async function openLocalDatabase(folder?: string): Promise<Database> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");

  if (folder) await mkdir(folder, { recursive: true });
  const db = drizzle({ client: await PGlite.create(folder), ...CASING });
  await migrate(db, MIGRATIONS);
  return db;
}

/** Connects to a Postgres server. Migrations run separately, with `pnpm db:migrate`. */
async function connectToServer(connectionString: string): Promise<Database> {
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const pool = new Pool({ connectionString });
  // Servers close idle connections, for example when they restart. The pool then opens a new one, but
  // without this listener the error would stop the whole app.
  pool.on("error", (error) => console.error("An idle database connection was lost.", error.message));
  return drizzle({ client: pool, ...CASING });
}

/** Whether data is stored on this computer, rather than on a server that others may use too. */
export const usesLocalDatabase = () => !process.env.DATABASE_URL;

// Kept on globalThis because development reloads would otherwise open the database repeatedly.
const cache = globalThis as { tailorkitDatabase?: Promise<Database> };

export function getDatabase(): Promise<Database> {
  cache.tailorkitDatabase ??= (
    process.env.DATABASE_URL
      ? connectToServer(process.env.DATABASE_URL)
      : openLocalDatabase(process.env.LOCAL_DATABASE_FOLDER || ".data/postgres")
  ).catch((error: unknown) => {
    cache.tailorkitDatabase = undefined;
    throw error;
  });
  return cache.tailorkitDatabase;
}
