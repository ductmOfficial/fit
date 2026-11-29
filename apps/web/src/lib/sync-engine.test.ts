import { PGlite } from "@electric-sql/pglite";
import {
  createExercise,
  getSyncState,
  listBodyWeights,
  listExercises,
  openDb,
  saveBodyWeight,
  type Db,
} from "@fit/db";
import { beforeEach, describe, expect, it } from "vitest";

import { TEST_SIGNUP_CODE, createTestServer } from "../test/sync-server";
import { SyncHttpError, createSyncApi, type SyncApi } from "./sync-api";
import {
  InvalidRecoveryCodeError,
  joinSync,
  syncNow,
  turnOffSync,
  turnOnSync,
} from "./sync-engine";

let api: SyncApi;
let server: PGlite;
let phone: Db;
let laptop: Db;

beforeEach(async () => {
  const test = await createTestServer();
  server = test.db;
  api = createSyncApi("/api", test.fetcher);
  phone = await openDb(new PGlite());
  laptop = await openDb(new PGlite());
});

const names = async (db: Db) => (await listExercises(db)).map((e) => e.name);

describe("sync between two devices", () => {
  it("turns on, joins and keeps both devices in step", async () => {
    await createExercise(phone, { name: "Belt squat", equipment: "machine", muscleGroup: "quads" });
    const code = await turnOnSync(phone, api, TEST_SIGNUP_CODE);
    expect(code).toMatch(/^([0-9A-Z]{4}-){6}[0-9A-Z]{2}$/);
    expect(await getSyncState(phone, "recoveryCode")).toBe(code);

    await joinSync(laptop, api, code.toLowerCase());
    expect(await names(laptop)).toContain("Belt squat");

    await saveBodyWeight(laptop, "2026-11-29", 72_400);
    expect(await syncNow(laptop, api)).toEqual({ applied: 0, pushed: 1 });
    expect(await syncNow(phone, api)).toEqual({ applied: 1, pushed: 0 });
    expect(await listBodyWeights(phone)).toEqual([{ measuredOn: "2026-11-29", weightG: 72_400 }]);

    // Nothing new: nothing moves, and a device never re-applies its own batches.
    expect(await syncNow(laptop, api)).toEqual({ applied: 0, pushed: 0 });
  });

  it("joins changes pushed after the snapshot", async () => {
    const code = await turnOnSync(phone, api, TEST_SIGNUP_CODE);
    await saveBodyWeight(phone, "2026-11-28", 73_000);
    await syncNow(phone, api);
    await joinSync(laptop, api, code);
    expect(await listBodyWeights(laptop)).toHaveLength(1);
  });

  it("keeps the server blind to the content", async () => {
    await createExercise(phone, { name: "Belt squat", equipment: "machine", muscleGroup: "quads" });
    await turnOnSync(phone, api, TEST_SIGNUP_CODE);
    await saveBodyWeight(phone, "2026-11-29", 72_400);
    await syncNow(phone, api);
    const { rows } = await server.query<{ dump: string }>(
      "select concat_ws(' ', (select string_agg(ciphertext, ' ') from changes), (select string_agg(ciphertext, ' ') from snapshots)) as dump",
    );
    const dump = atob((rows[0]?.dump ?? "").split(" ")[0] ?? "");
    expect(dump).not.toContain("Belt");
    expect(rows[0]?.dump).not.toContain("72400");
  });

  it("refuses a wrong recovery code or signup code", async () => {
    await turnOnSync(phone, api, TEST_SIGNUP_CODE);
    await expect(joinSync(laptop, api, "not a code")).rejects.toThrow(InvalidRecoveryCodeError);
    await expect(joinSync(laptop, api, "0000-0000-0000-0000-0000-0000-00")).rejects.toThrow(
      InvalidRecoveryCodeError,
    );
    await expect(turnOnSync(laptop, api, "guess")).rejects.toMatchObject({
      status: 403,
      code: "wrong-signup-code",
    } satisfies Partial<SyncHttpError>);
    expect(await getSyncState(laptop, "authToken")).toBeUndefined();
  });

  it("does nothing while off, and stops when turned off", async () => {
    expect(await syncNow(phone, api)).toBeNull();
    await turnOnSync(phone, api, TEST_SIGNUP_CODE);
    await turnOffSync(phone);
    expect(await syncNow(phone, api)).toBeNull();
  });

  it("passes server errors other than a bad token through", async () => {
    const broken = createSyncApi("/api", () =>
      Promise.resolve(new Response("oops", { status: 500 })),
    );
    await expect(
      joinSync(laptop, broken, "0000-0000-0000-0000-0000-0000-00"),
    ).rejects.toMatchObject({
      status: 500,
      code: "unknown",
    });
  });
});
