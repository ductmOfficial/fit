import { beforeEach, describe, expect, it } from "vitest";

import { listBodyWeights, saveBodyWeight } from "./body";
import type { Db } from "./client";
import { InvalidInputError } from "./exercises";
import {
  createScan,
  deleteScan,
  emptyScanInput,
  getScan,
  listScans,
  updateScan,
  type SegmentInput,
} from "./scans";
import { memoryDb } from "./test-utils";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

const at = new Date("2026-11-20T02:00:00Z");
const input = { ...emptyScanInput(at, 80_000), fatMassG: 20_000, pbfX10: 250, deviceVersion: "v1" };
const trunk: SegmentInput = {
  region: "trunk",
  leanG: 26_000,
  fatG: 10_000,
  leanImbalanceX10: null,
  fatVerified: true,
};
const blankLeg: SegmentInput = {
  region: "left_leg",
  leanG: null,
  fatG: null,
  leanImbalanceX10: null,
  fatVerified: true,
};

describe("scans", () => {
  it("creates a report with its regions and skips empty regions", async () => {
    const id = await createScan(db, input, [trunk, blankLeg]);
    const scan = await getScan(db, id);
    expect(scan).toMatchObject({ weightG: 80_000, fatMassG: 20_000, pbfX10: 250 });
    expect(scan?.segments.map((s) => s.region)).toEqual(["trunk"]);
  });

  it("adds the report's weight to a day without one, and leaves a weighed day alone", async () => {
    await createScan(db, input, [], { dailyWeightDay: "2026-11-20" });
    await saveBodyWeight(db, "2026-11-21", 79_000);
    await createScan(db, { ...input, weightG: 81_000 }, [], { dailyWeightDay: "2026-11-21" });
    await createScan(db, input, []);
    expect(await listBodyWeights(db)).toEqual([
      { measuredOn: "2026-11-20", weightG: 80_000 },
      { measuredOn: "2026-11-21", weightG: 79_000 },
    ]);
  });

  it("lists newest first, replaces regions on update and deletes as a tombstone", async () => {
    const older = await createScan(db, input, [trunk]);
    const newer = await createScan(
      db,
      { ...input, measuredAt: new Date("2026-11-27T02:00:00Z") },
      [],
    );
    expect((await listScans(db)).map((s) => s.id)).toEqual([newer, older]);

    await updateScan(db, older, { ...input, fatMassG: 19_500 }, [
      { ...trunk, leanG: 26_200 },
      { ...blankLeg, leanG: 9000 },
    ]);
    const updated = await getScan(db, older);
    expect(updated?.fatMassG).toBe(19_500);
    expect(updated?.segments.map((s) => [s.region, s.leanG])).toEqual([
      ["trunk", 26_200],
      ["left_leg", 9000],
    ]);

    await deleteScan(db, newer);
    expect((await listScans(db)).map((s) => s.id)).toEqual([older]);
    expect(await getScan(db, newer)).toBeUndefined();
    expect(await listScans(await memoryDb().then((m) => m.db))).toEqual([]);
  });

  it("rejects values a person could not have", async () => {
    await expect(createScan(db, { ...input, weightG: 10_000 }, [])).rejects.toThrow(
      InvalidInputError,
    );
    await expect(createScan(db, { ...input, smmG: -1 }, [])).rejects.toMatchObject({
      field: "smmG",
    });
    await expect(createScan(db, { ...input, fatMassG: 90_000 }, [])).rejects.toMatchObject({
      field: "fatMassG",
    });
    await expect(createScan(db, { ...input, pbfX10: 1200 }, [])).rejects.toMatchObject({
      field: "pbfX10",
    });
    await expect(createScan(db, input, [trunk, trunk])).rejects.toMatchObject({
      field: "segments",
    });
    expect(await listScans(db)).toEqual([]);
  });
});
