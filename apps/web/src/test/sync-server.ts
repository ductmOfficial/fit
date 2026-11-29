import { PGlite } from "@electric-sql/pglite";
import { SERVER_SCHEMA, handleSyncRequest } from "@fit/sync/server";

export const TEST_SIGNUP_CODE = "test-signup";

/**
 * A sync server in the test process: the production handlers on an in-memory database, reached
 * through a `fetch` with the same signature as the browser's.
 */
export async function createTestServer() {
  const db = new PGlite();
  await db.exec(SERVER_SCHEMA);
  const fetcher = (async (input: string | URL, init?: RequestInit) =>
    handleSyncRequest(new Request(new URL(input, "http://localhost"), init), {
      db,
      signupCode: TEST_SIGNUP_CODE,
    })) as typeof fetch;
  return { db, fetcher };
}
