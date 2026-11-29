import { PGliteWorker } from "@electric-sql/pglite/worker";
import { openDb, type Db } from "@fit/db";

let dbPromise: Promise<Db> | undefined;

/** Opens (once) the database in a Web Worker, then migrates it and seeds the exercise library. */
export function getDb(): Promise<Db> {
  dbPromise ??= (async () => {
    const client = new PGliteWorker(
      new Worker(new URL("./pglite.worker.ts", import.meta.url), { type: "module" }),
      { dataDir: "idb://fit" },
    );
    await client.waitReady;
    return openDb(client);
  })();
  return dbPromise;
}
