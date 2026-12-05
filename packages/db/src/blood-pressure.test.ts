import { beforeEach, describe, expect, it } from "vitest";

import { createReading, deleteReading, listReadings, type ReadingInput } from "./blood-pressure";
import type { Db } from "./client";
import { InvalidInputError } from "./exercises";
import { createScan, emptyScanInput } from "./scans";
import { memoryDb } from "./test-utils";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

const reading = (patch: Partial<ReadingInput> = {}): ReadingInput => ({
  measuredAt: new Date("2026-11-20T00:00:00Z"),
  systolic: 120,
  diastolic: 78,
  pulse: 66,
  location: "home",
  device: null,
  minutesSinceCaffeine: null,
  arm: null,
  scanId: null,
  note: null,
  ...patch,
});

describe("blood pressure", () => {
  it("saves readings newest first and deletes as a tombstone", async () => {
    const older = await createReading(db, reading());
    const newer = await createReading(
      db,
      reading({ measuredAt: new Date("2026-11-21T00:00:00Z"), arm: "left" }),
    );
    expect((await listReadings(db)).map((r) => r.id)).toEqual([newer, older]);
    await deleteReading(db, newer);
    expect((await listReadings(db)).map((r) => r.id)).toEqual([older]);
  });

  it("points at the value that is out of range", async () => {
    await expect(createReading(db, reading({ systolic: 50 }))).rejects.toMatchObject({
      field: "systolic",
    });
    await expect(createReading(db, reading({ diastolic: 20 }))).rejects.toMatchObject({
      field: "diastolic",
    });
    await expect(createReading(db, reading({ diastolic: 130 }))).rejects.toMatchObject({
      field: "diastolic",
    });
    await expect(createReading(db, reading({ pulse: 300 }))).rejects.toThrow(InvalidInputError);
    expect(await listReadings(db)).toEqual([]);
  });

  it("saves a station's reading with its report", async () => {
    const scanId = await createScan(
      db,
      {
        ...emptyScanInput(new Date("2026-11-22T02:00:00Z"), 80_000),
        device: "Station",
        minutesSinceCaffeine: 60,
      },
      [],
      { stationReading: { systolic: 138, diastolic: 88, pulse: 74 } },
    );
    expect(await listReadings(db)).toMatchObject([
      {
        systolic: 138,
        diastolic: 88,
        pulse: 74,
        location: "station",
        scanId,
        device: "Station",
        minutesSinceCaffeine: 60,
      },
    ]);
    await expect(
      createScan(db, emptyScanInput(new Date(), 80_000), [], {
        stationReading: { systolic: 90, diastolic: 95, pulse: null },
      }),
    ).rejects.toMatchObject({ field: "diastolic" });
  });
});
