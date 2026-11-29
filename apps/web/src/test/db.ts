import { PGlite } from "@electric-sql/pglite";
import { openDb, type Db } from "@fit/db";

/**
 * Stands in for `db/client` in component tests: a real PGlite database in memory instead of the
 * Web Worker and IndexedDB. Use with
 * `vi.mock("../db/client", async () => (await import("../test/db")).clientMock)`.
 */
let current: Promise<Db> = Promise.resolve(undefined as unknown as Db);

/** A fresh, migrated and seeded database for the next test. */
export async function resetTestDb(): Promise<Db> {
  current = openDb(new PGlite());
  return current;
}

/** Makes `getDb` hang or fail, to show the loading and error states. */
export function setTestDb(db: Promise<Db>): void {
  current = db;
}

export const clientMock = { getDb: () => current };
