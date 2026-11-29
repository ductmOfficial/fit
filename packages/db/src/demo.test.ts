import { beforeEach, describe, expect, it } from "vitest";

import { listBodyWeights } from "./body";
import type { Db } from "./client";
import { DEMO_WEEKS, seedDemo } from "./demo";
import { listWorkoutSummaries } from "./history";
import { listTemplates } from "./templates";
import { memoryDb } from "./test-utils";
import { exerciseSessions, getActiveWorkout } from "./workouts";
import { builtinExerciseId } from "./builtin-exercises";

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
