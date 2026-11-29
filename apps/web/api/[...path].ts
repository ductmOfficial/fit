/**
 * Sync API on Vercel Functions (ADR 0004): one catch-all function for /api/space and /api/sync/*.
 * DATABASE_URL points at Postgres (Neon); SIGNUP_CODE allows the first device to create a space.
 */
import { handleSyncRequest, type SqlClient } from "@fit/sync/server";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
const db: SqlClient = { query: (text, params) => pool.query(text, params) };

export function GET(request: Request): Promise<Response> {
  return handleSyncRequest(request, { db, signupCode: process.env.SIGNUP_CODE });
}

export { GET as POST, GET as PUT };
