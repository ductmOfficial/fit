/**
 * Creates the sync server's tables in the database named by DATABASE_URL. Safe to run again.
 * Usage: DATABASE_URL=… pnpm --filter @fit/web db:server
 */
import { SERVER_SCHEMA } from "@fit/sync/server";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query(SERVER_SCHEMA);
await client.end();
console.log("Sync server tables are ready.");
