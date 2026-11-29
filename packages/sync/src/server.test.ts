import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";

import { MAX_BODY_BYTES, SERVER_SCHEMA, handleSyncRequest } from "./server.js";

let db: PGlite;
const signupCode = "let-me-in";
const token = "a".repeat(64);
const other = "b".repeat(64);

beforeEach(async () => {
  db = new PGlite();
  await db.exec(SERVER_SCHEMA);
});

function call(
  method: string,
  path: string,
  {
    body,
    auth = token,
    code = signupCode,
  }: { body?: unknown; auth?: string | null; code?: string } = {},
) {
  const headers = new Headers({ "content-type": "application/json" });
  if (auth) headers.set("authorization", `Bearer ${auth}`);
  const request = new Request(`https://fit.example${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  return handleSyncRequest(request, {
    db,
    signupCode: code || undefined,
  });
}

async function createSpace(auth = token) {
  return call("POST", "/api/space", { auth, body: { signupCode, wrappedKey: "d3JhcHBlZA==" } });
}

const push = (n: number, auth = token) =>
  call("POST", "/api/sync/push", {
    auth,
    body: { deviceId: "phone", iv: "aXY=", ciphertext: btoa(`batch ${String(n)}`) },
  });

describe("creating a space", () => {
  it("needs the signup code and a token, once per token", async () => {
    expect((await call("POST", "/api/space", { code: "", body: {} })).status).toBe(503);
    expect((await call("POST", "/api/space", { auth: null, body: {} })).status).toBe(401);
    expect(
      (await call("POST", "/api/space", { body: { signupCode: "guess", wrappedKey: "eA==" } }))
        .status,
    ).toBe(403);
    expect(
      (await call("POST", "/api/space", { body: { signupCode, wrappedKey: "not base64!" } }))
        .status,
    ).toBe(400);
    expect((await call("POST", "/api/space", { body: "{oops" })).status).toBe(400);
    expect((await call("POST", "/api/space", { body: "42" })).status).toBe(400);
    expect((await createSpace()).status).toBe(201);
    expect((await createSpace()).status).toBe(409);
  });

  it("stores only a hash of the token", async () => {
    await createSpace();
    const { rows } = await db.query<{ auth_hash: string }>("select auth_hash from spaces");
    expect(rows[0]?.auth_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]?.auth_hash).not.toBe(token);
  });
});

describe("authenticated routes", () => {
  it("refuse unknown or malformed tokens", async () => {
    await createSpace();
    for (const auth of [other, "short", null]) {
      expect((await call("GET", "/api/space/key", { auth })).status).toBe(401);
    }
  });

  it("return the wrapped key", async () => {
    await createSpace();
    const response = await call("GET", "/api/space/key");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ wrappedKey: "d3JhcHBlZA==" });
  });

  it("store pushed batches in order and page through them", async () => {
    await createSpace();
    await createSpace(other);
    for (let i = 1; i <= 101; i++) {
      const response = await push(i);
      expect(await response.json()).toEqual({ seq: i });
    }
    await push(999, other);

    const first = (await (await call("GET", "/api/sync/pull?after=0")).json()) as {
      changes: { seq: number; deviceId: string; ciphertext: string }[];
      more: boolean;
    };
    expect(first.changes).toHaveLength(100);
    expect(first.more).toBe(true);
    expect(first.changes[0]).toEqual({
      seq: 1,
      deviceId: "phone",
      iv: "aXY=",
      ciphertext: btoa("batch 1"),
    });
    const rest = (await (await call("GET", "/api/sync/pull?after=100")).json()) as {
      changes: { seq: number }[];
      more: boolean;
    };
    expect(rest).toEqual({
      changes: [expect.objectContaining({ seq: 101 }) as object],
      more: false,
    });
    // Another space never sees these batches.
    const theirs = (await (await call("GET", "/api/sync/pull", { auth: other })).json()) as {
      changes: unknown[];
    };
    expect(theirs.changes).toHaveLength(1);
  });

  it("validate pushes and pulls", async () => {
    await createSpace();
    expect(
      (
        await call("POST", "/api/sync/push", {
          body: { deviceId: "bad id!", iv: "aXY=", ciphertext: "eA==" },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call("POST", "/api/sync/push", {
          body: { deviceId: "p", iv: "aXY=", ciphertext: "" },
        })
      ).status,
    ).toBe(400);
    expect(
      (await call("POST", "/api/sync/push", { body: "x".repeat(MAX_BODY_BYTES + 1) })).status,
    ).toBe(413);
    expect((await call("POST", "/api/sync/push", { body: "[" })).status).toBe(400);
    expect((await call("GET", "/api/sync/pull?after=-1")).status).toBe(400);
    expect((await call("GET", "/api/sync/pull?after=x")).status).toBe(400);
    expect((await call("DELETE", "/api/sync/push")).status).toBe(404);
  });

  it("keep one snapshot per space that covers the changes so far", async () => {
    await createSpace();
    expect((await call("GET", "/api/sync/snapshot")).status).toBe(404);
    expect(
      await (
        await call("PUT", "/api/sync/snapshot", { body: { iv: "aXY=", ciphertext: "c25hcA==" } })
      ).json(),
    ).toEqual({ seq: 0 });
    await push(1);
    await push(2);
    expect(
      await (
        await call("PUT", "/api/sync/snapshot/", { body: { iv: "aXY=", ciphertext: "c25hcDI=" } })
      ).json(),
    ).toEqual({ seq: 2 });
    expect(await (await call("GET", "/api/sync/snapshot")).json()).toEqual({
      seq: 2,
      iv: "aXY=",
      ciphertext: "c25hcDI=",
    });
    expect(
      (await call("PUT", "/api/sync/snapshot", { body: { iv: "", ciphertext: "eA==" } })).status,
    ).toBe(400);
    expect((await call("PUT", "/api/sync/snapshot", { body: "nope" })).status).toBe(400);
  });
});
