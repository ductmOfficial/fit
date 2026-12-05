import { beforeEach, describe, expect, it } from "vitest";

import { listBodyWeights } from "./body";
import type { Db } from "./client";
import { DEMO_WEEKS, seedDemo } from "./demo";
import { listWorkoutSummaries } from "./history";
import { listTemplates } from "./templates";
import { memoryDb } from "./test-utils";
import { exerciseSessions, getActiveWorkout } from "./workouts";
import { builtinExerciseId } from "./builtin-exercises";
import { listReadings } from "./blood-pressure";
import { listScans } from "./scans";
import { listTapeDays } from "./tape";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

describe("seedDemo", () => {
  it("fills eight weeks of finished workouts, templates and body weights before now", async () => {
    const now = new Date(2026, 10, 29, 12);
    await seedDemo(db, now);
    expect((await listTemplates(db)).map((t) => t.name)).toEqual(["Push", "Pull", "Legs"]);
    const workouts = await listWorkoutSummaries(db);
    expect(workouts).toHaveLength(DEMO_WEEKS * 3);
    expect(workouts.every((w) => w.startedAt < now && w.setCount === 9)).toBe(true);
    expect(await getActiveWorkout(db)).toBeUndefined();
    expect(await listBodyWeights(db)).toHaveLength(DEMO_WEEKS * 3);

    const bench = await exerciseSessions(db, builtinExerciseId("bench-press"));
    const first = bench[0]?.sets[0]?.weightG ?? 0;
    const last = bench.at(-1)?.sets[0]?.weightG ?? 0;
    expect(last - first).toBe(2500 * (DEMO_WEEKS - 1));
  });

  it("adds sample reports, blood pressure and tape days", async () => {
    const now = new Date(2026, 10, 29, 12);
    await seedDemo(db, now);
    const scans = await listScans(db);
    expect(scans).toHaveLength(4);
    expect(scans.every((s) => s.measuredAt < now && s.segments.length === 5)).toBe(true);
    expect(scans[0]?.ranges?.pbfX10).toEqual({ low: 100, high: 200 });
    // Newest first: fat went down between the first and the last report.
    expect((scans.at(-1)?.fatMassG ?? 0) - (scans[0]?.fatMassG ?? 0)).toBe(2200);

    const readings = await listReadings(db);
    expect(readings.filter((r) => r.location === "station")).toHaveLength(4);
    const home = readings.filter((r) => r.location === "home");
    expect(home.length).toBeGreaterThan(10);
    expect(home.every((r) => r.measuredAt < now && r.diastolic < r.systolic)).toBe(true);

    expect((await listTapeDays(db)).map((d) => d.values.waist)).toEqual([860, 845, 830]);
  });

  it("looks the same every time", async () => {
    const now = new Date(2026, 10, 29, 12);
    await seedDemo(db, now);
    const { db: other } = await memoryDb();
    await seedDemo(other, now);
    const shape = async (d: Db) =>
      (await listWorkoutSummaries(d)).map((w) => [w.startedAt.getTime(), w.volume]);
    expect(await shape(other)).toEqual(await shape(db));
  });
});
