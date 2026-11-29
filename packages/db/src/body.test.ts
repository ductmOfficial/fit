import { beforeEach, describe, expect, it } from "vitest";

import { bodyMetricId, deleteBodyWeight, listBodyWeights, saveBodyWeight } from "./body";
import type { Db } from "./client";
import { InvalidInputError } from "./exercises";
import { bodyMetric } from "./schema";
import { memoryDb } from "./test-utils";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

describe("body weight", () => {
  it("keeps one value per day, oldest first", async () => {
    await saveBodyWeight(db, "2026-11-29", 72_400);
    await saveBodyWeight(db, "2026-11-27", 72_900);
    await saveBodyWeight(db, "2026-11-29", 72_100);
    expect(await listBodyWeights(db)).toEqual([
      { measuredOn: "2026-11-27", weightG: 72_900 },
      { measuredOn: "2026-11-29", weightG: 72_100 },
    ]);
    const rows = await db.select().from(bodyMetric);
    expect(rows.map((r) => r.id).sort()).toEqual(["weight:2026-11-27", "weight:2026-11-29"]);
  });

  it("deletes as a tombstone and comes back when saved again", async () => {
    await saveBodyWeight(db, "2026-11-29", 72_400);
    await deleteBodyWeight(db, "2026-11-29");
    expect(await listBodyWeights(db)).toEqual([]);
    await saveBodyWeight(db, "2026-11-29", 72_000);
    expect(await listBodyWeights(db)).toEqual([{ measuredOn: "2026-11-29", weightG: 72_000 }]);
  });

  it("rejects bad dates and unlikely weights", async () => {
    for (const day of ["29/11/2026", "2026-02-30", "2026-13-01"]) {
      await expect(saveBodyWeight(db, day, 72_000)).rejects.toThrow(InvalidInputError);
    }
    for (const grams of [19_999, 400_001, 72_000.5]) {
      await expect(saveBodyWeight(db, "2026-11-29", grams)).rejects.toThrow(InvalidInputError);
    }
  });

  it("builds the shared id from kind and day", () => {
    expect(bodyMetricId("weight", "2026-11-29")).toBe("weight:2026-11-29");
  });
});
