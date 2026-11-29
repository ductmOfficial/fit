import { PGliteWorker } from "@electric-sql/pglite/worker";
import { openDb, seedDemo, type Db } from "@fit/db";

import { detectDemo } from "../lib/demo";

let dbPromise: Promise<Db> | undefined;

/**
 * Opens (once) the database in a Web Worker, then migrates it and seeds the exercise library. In
 * demo mode it is a separate in-memory database filled with sample data.
 */
export function getDb(): Promise<Db> {
  dbPromise ??= (async () => {
    const demo = detectDemo();
    const client = new PGliteWorker(
      new Worker(new URL("./pglite.worker.ts", import.meta.url), { type: "module" }),
      // A different id keeps demo tabs from sharing the stored database's worker.
      demo ? { dataDir: "memory://", id: "fit-demo" } : { dataDir: "idb://fit" },
    );
    await client.waitReady;
    const db = await openDb(client);
    if (demo && (await db.query.workout.findFirst()) === undefined) await seedDemo(db);
    return db;
  })();
  return dbPromise;
}
