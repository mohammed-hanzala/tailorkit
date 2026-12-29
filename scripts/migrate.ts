import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.log("DATABASE_URL is not set. The local database migrates itself when the app starts.");
  process.exit();
}

const client = new Client({ connectionString });
await client.connect();
try {
  await migrate(drizzle({ client, casing: "snake_case" }), { migrationsFolder: "./drizzle" });
  console.log("Database is up to date.");
} finally {
  await client.end();
}
