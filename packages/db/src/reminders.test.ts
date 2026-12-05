import { beforeEach, describe, expect, it } from "vitest";

import { createReading, deleteReading, type ReadingInput } from "./blood-pressure";
import type { Db } from "./client";
import { lastMeasured } from "./reminders";
import { createScan, deleteScan, emptyScanInput } from "./scans";
import { saveTapeDay } from "./tape";
import { memoryDb } from "./test-utils";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

const reading = (at: string, location: ReadingInput["location"]): ReadingInput => ({
  measuredAt: new Date(at),
  systolic: 120,
  diastolic: 78,
  pulse: 66,
  location,
  device: null,
  minutesSinceCaffeine: null,
  arm: null,
  scanId: null,
  note: null,
});

describe("last measured", () => {
  it("is empty before anything is measured", async () => {
    expect(await lastMeasured(db)).toEqual({ scan: null, tape: null, bp: null });
  });

  it("takes the latest live scan, tape day and home reading", async () => {
    await createScan(db, emptyScanInput(new Date("2026-11-01T01:00:00Z"), 70_000), []);
    const later = await createScan(
      db,
      emptyScanInput(new Date("2026-11-15T01:00:00Z"), 70_000),
      [],
    );
    await deleteScan(db, later);
    await saveTapeDay(db, "2026-11-10", { waist: 870 }, null);
    await saveTapeDay(db, "2026-11-12", { chest: 1010 }, null);
    await createReading(db, reading("2026-11-20T00:00:00Z", "home"));
    const removed = await createReading(db, reading("2026-11-22T00:00:00Z", "home"));
    await deleteReading(db, removed);
    await createReading(db, reading("2026-11-25T00:00:00Z", "station"));

    expect(await lastMeasured(db)).toEqual({
      scan: new Date("2026-11-01T01:00:00Z"),
      tape: "2026-11-12",
      bp: new Date("2026-11-20T00:00:00Z"),
    });
  });
});
