/**
 * Sync server handlers (ADR 0004). The server stores ciphertext and its order, nothing else.
 * They take a minimal SQL client so tests run on PGlite and production on `pg` against Postgres.
 */
import { hashToken } from "./keys.js";

export interface SqlClient {
  query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
}

export interface SyncServerOptions {
  readonly db: SqlClient;
  /** Required to create a space; without it, no space can be created. */
  readonly signupCode: string | undefined;
}

/** Largest request body accepted, in bytes. */
export const MAX_BODY_BYTES = 1024 * 1024;
const PULL_LIMIT = 100;

export const SERVER_SCHEMA = `
create table if not exists spaces (
  id text primary key,
  auth_hash text not null unique,
  wrapped_key text not null,
  created_at timestamptz not null default now()
);
create table if not exists changes (
  seq bigserial primary key,
  space_id text not null references spaces (id) on delete cascade,
  device_id text not null,
  iv text not null,
  ciphertext text not null,
  created_at timestamptz not null default now()
);
create index if not exists changes_space_seq on changes (space_id, seq);
create table if not exists snapshots (
  space_id text primary key references spaces (id) on delete cascade,
  seq bigint not null,
  iv text not null,
  ciphertext text not null,
  created_at timestamptz not null default now()
);
`;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

const error = (status: number, code: string) => json(status, { error: code });

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const isBase64 = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= max && BASE64.test(v);
const isDeviceId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,64}$/.test(v);

function bearer(request: Request): string | null {
  const match = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "");
  return match?.[1] ?? null;
}

async function spaceOf(request: Request, db: SqlClient): Promise<string | null> {
  const token = bearer(request);
  if (!token) return null;
  const rows = (
    await db.query("select id from spaces where auth_hash = $1", [await hashToken(token)])
  ).rows as { id: string }[];
  return rows[0]?.id ?? null;
}

async function readJson(request: Request): Promise<Record<string, unknown> | Response> {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return error(413, "too-large");
  try {
    const value = JSON.parse(text) as unknown;
    return typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : error(400, "bad-request");
  } catch {
    return error(400, "bad-request");
  }
}

/** Handles `/api/space`, `/api/space/key` and `/api/sync/*`. */
export async function handleSyncRequest(
  request: Request,
  { db, signupCode }: SyncServerOptions,
): Promise<Response> {
  const path = new URL(request.url).pathname.replace(/\/+$/, "");
  const route = `${request.method} ${path}`;

  if (route === "POST /api/space") {
    if (!signupCode) return error(503, "signup-closed");
    const token = bearer(request);
    if (!token) return error(401, "unauthorized");
    const body = await readJson(request);
    if (body instanceof Response) return body;
    if (body.signupCode !== signupCode) return error(403, "wrong-signup-code");
    if (!isBase64(body.wrappedKey, 200)) return error(400, "bad-request");
    const authHash = await hashToken(token);
    const rows = (
      await db.query(
        "insert into spaces (id, auth_hash, wrapped_key) values ($1, $2, $3) on conflict (auth_hash) do nothing returning id",
        [crypto.randomUUID(), authHash, body.wrappedKey],
      )
    ).rows as { id: string }[];
    return rows.length === 0 ? error(409, "exists") : json(201, { ok: true });
  }

  const space = await spaceOf(request, db);
  if (!space) return error(401, "unauthorized");

  switch (route) {
    case "GET /api/space/key": {
      const rows = (await db.query("select wrapped_key from spaces where id = $1", [space]))
        .rows as { wrapped_key: string }[];
      return json(200, { wrappedKey: rows[0]?.wrapped_key });
    }
    case "POST /api/sync/push": {
      const body = await readJson(request);
      if (body instanceof Response) return body;
      if (
        !isDeviceId(body.deviceId) ||
        !isBase64(body.iv, 32) ||
        !isBase64(body.ciphertext, MAX_BODY_BYTES)
      ) {
        return error(400, "bad-request");
      }
      const rows = (
        await db.query(
          "insert into changes (space_id, device_id, iv, ciphertext) values ($1, $2, $3, $4) returning seq",
          [space, body.deviceId, body.iv, body.ciphertext],
        )
      ).rows as { seq: string | number }[];
      return json(200, { seq: Number(rows[0]?.seq) });
    }
    case "GET /api/sync/pull": {
      const after = Number(new URL(request.url).searchParams.get("after") ?? "0");
      if (!Number.isSafeInteger(after) || after < 0) return error(400, "bad-request");
      const rows = (
        await db.query(
          "select seq, device_id, iv, ciphertext from changes where space_id = $1 and seq > $2 order by seq limit $3",
          [space, after, PULL_LIMIT + 1],
        )
      ).rows as {
        seq: string | number;
        device_id: string;
        iv: string;
        ciphertext: string;
      }[];
      return json(200, {
        changes: rows.slice(0, PULL_LIMIT).map((r) => ({
          seq: Number(r.seq),
          deviceId: r.device_id,
          iv: r.iv,
          ciphertext: r.ciphertext,
        })),
        more: rows.length > PULL_LIMIT,
      });
    }
    case "PUT /api/sync/snapshot": {
      const body = await readJson(request);
      if (body instanceof Response) return body;
      if (!isBase64(body.iv, 32) || !isBase64(body.ciphertext, MAX_BODY_BYTES)) {
        return error(400, "bad-request");
      }
      // The snapshot covers every change stored so far.
      const rows = (
        await db.query(
          `insert into snapshots (space_id, seq, iv, ciphertext)
         values ($1, coalesce((select max(seq) from changes where space_id = $1), 0), $2, $3)
         on conflict (space_id) do update set seq = excluded.seq, iv = excluded.iv,
           ciphertext = excluded.ciphertext, created_at = now()
         returning seq`,
          [space, body.iv, body.ciphertext],
        )
      ).rows as { seq: string | number }[];
      return json(200, { seq: Number(rows[0]?.seq) });
    }
    case "GET /api/sync/snapshot": {
      const rows = (
        await db.query("select seq, iv, ciphertext from snapshots where space_id = $1", [space])
      ).rows as { seq: string | number; iv: string; ciphertext: string }[];
      const row = rows[0];
      return row
        ? json(200, { seq: Number(row.seq), iv: row.iv, ciphertext: row.ciphertext })
        : error(404, "no-snapshot");
    }
    default:
      return error(404, "not-found");
  }
}
