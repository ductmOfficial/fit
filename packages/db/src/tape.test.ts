import { beforeEach, describe, expect, it } from "vitest";

import { listBodyWeights, saveBodyWeight } from "./body";
import type { Db } from "./client";
import { InvalidInputError } from "./exercises";
import { deleteTapeDay, listTapeDays, saveTapeDay } from "./tape";
import { memoryDb } from "./test-utils";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

describe("tape measurements", () => {
  it("groups a day's measurements with its note, oldest first", async () => {
    await saveTapeDay(db, "2026-11-25", { waist: 810, hip: 990 }, "  fasted ");
    await saveTapeDay(
      db,
      "2026-11-18",
      { chest: 1010, waist: 870, hip: 990, shoulder_circumference: 1150, shoulder_width: 420 },
      "evening",
    );
    expect(await listTapeDays(db)).toEqual([
      {
        measuredOn: "2026-11-18",
        values: {
          chest: 1010,
          waist: 870,
          hip: 990,
          shoulder_circumference: 1150,
          shoulder_width: 420,
        },
        note: "evening",
      },
      { measuredOn: "2026-11-25", values: { waist: 810, hip: 990 }, note: "fasted" },
    ]);
  });

  it("replaces a day and clears the kinds left out", async () => {
    await saveTapeDay(db, "2026-11-18", { chest: 1010, waist: 870 }, null);
    await saveTapeDay(db, "2026-11-18", { waist: 865 }, null);
    expect(await listTapeDays(db)).toEqual([
      { measuredOn: "2026-11-18", values: { waist: 865 }, note: null },
    ]);
    await saveTapeDay(db, "2026-11-18", { chest: 1020, waist: 865 }, null);
    expect((await listTapeDays(db))[0]?.values).toEqual({ chest: 1020, waist: 865 });
  });

  it("deletes a day without touching body weight", async () => {
    await saveBodyWeight(db, "2026-11-18", 78_300);
    await saveTapeDay(db, "2026-11-18", { waist: 870 }, null);
    await deleteTapeDay(db, "2026-11-18");
    expect(await listTapeDays(db)).toEqual([]);
    expect(await listBodyWeights(db)).toHaveLength(1);
  });

  it("refuses values that cannot be right", async () => {
    await expect(saveTapeDay(db, "2026-11-18", { waist: 50 }, null)).rejects.toMatchObject({
      field: "waist",
    });
    await expect(saveTapeDay(db, "2026-11-18", { hip: 870.5 }, null)).rejects.toThrow(
      InvalidInputError,
    );
    expect(await listTapeDays(db)).toEqual([]);
  });
});
