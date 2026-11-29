import type { PGlite, PGliteInterface } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";

import { migrate } from "./migrate";
import * as schema from "./schema";
import { ensureSeed } from "./seed";

export type Db = PgliteDatabase<typeof schema>;
/** A Db or a transaction on it; query functions accept both. */
export type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

export function createDb(client: PGliteInterface): Db {
  // PGliteWorker implements the same query and transaction interface that Drizzle uses.
  return drizzle({ client: client as PGlite, schema });
}

/** Migrates, seeds the built-in library and returns a ready Db. */
export async function openDb(client: PGliteInterface): Promise<Db> {
  await migrate(client);
  const db = createDb(client);
  await ensureSeed(db);
  return db;
}

/** A random id for a row created on this device (ADR 0003). */
export function newId(): string {
  return crypto.randomUUID();
}
