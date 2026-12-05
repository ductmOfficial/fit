import { beforeEach, describe, expect, it } from "vitest";

import { builtinExerciseId } from "./builtin-exercises";
import type { Db } from "./client";
import { listWorkoutSummaries, regionSets } from "./history";
import { createTemplate } from "./templates";
import { memoryDb } from "./test-utils";
import {
  addExerciseToWorkout,
  discardWorkout,
  finishWorkout,
  getWorkout,
  startWorkout,
  updateSet,
} from "./workouts";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

describe("listWorkoutSummaries", () => {
  it("is empty without finished workouts", async () => {
    await startWorkout(db);
    expect(await listWorkoutSummaries(db)).toEqual([]);
  });

  it("lists finished workouts newest first with their totals", async () => {
    const templateId = await createTemplate(db, { name: "Push", items: [] });
    const older = await startWorkout(db, { templateId, now: new Date("2026-11-20T07:00:00Z") });
    await addExerciseToWorkout(db, older, builtinExerciseId("bench-press"));
    await addExerciseToWorkout(db, older, builtinExerciseId("dip"));
    const sets = (await getWorkout(db, older))?.exercises.flatMap((e) => e.sets) ?? [];
    const [warmup, ...working] = sets;
    if (!warmup) throw new Error("no sets");
    await updateSet(db, warmup.id, { kind: "warmup", weightG: 40_000, reps: 10, done: true });
    for (const set of working.slice(0, 2)) {
      await updateSet(db, set.id, { weightG: 100_000, reps: 5, done: true });
    }
    await finishWorkout(db, older, new Date("2026-11-20T08:05:00Z"));

    const newer = await startWorkout(db, { now: new Date("2026-11-22T07:00:00Z") });
    await addExerciseToWorkout(db, newer, builtinExerciseId("deadlift"));
    const [set] = (await getWorkout(db, newer))?.exercises[0]?.sets ?? [];
    if (!set) throw new Error("no set");
    await updateSet(db, set.id, { weightG: 140_000, reps: 3, done: true });
    await finishWorkout(db, newer, new Date("2026-11-22T07:40:00Z"));

    const gone = await startWorkout(db, { now: new Date("2026-11-23T07:00:00Z") });
    await discardWorkout(db, gone);

    expect(await listWorkoutSummaries(db)).toEqual([
      {
        id: newer,
        startedAt: new Date("2026-11-22T07:00:00Z"),
        endedAt: new Date("2026-11-22T07:40:00Z"),
        templateName: null,
        exerciseCount: 1,
        setCount: 1,
        volume: 420_000,
      },
      {
        id: older,
        startedAt: new Date("2026-11-20T07:00:00Z"),
        endedAt: new Date("2026-11-20T08:05:00Z"),
        templateName: "Push",
        exerciseCount: 1,
        setCount: 2,
        volume: 1_000_000,
      },
    ]);
  });
});

describe("regionSets", () => {
  it("weights done working sets by region, secondary regions at half", async () => {
    const id = await startWorkout(db, { now: new Date("2026-11-24T07:00:00Z") });
    await addExerciseToWorkout(db, id, builtinExerciseId("bench-press"));
    await addExerciseToWorkout(db, id, builtinExerciseId("leg-curl"));
    const sets = (await getWorkout(db, id))?.exercises.flatMap((e) => e.sets) ?? [];
    const [warmup, ...rest] = sets;
    if (!warmup) throw new Error("no sets");
    await updateSet(db, warmup.id, { kind: "warmup", done: true });
    for (const set of rest.slice(0, 3)) await updateSet(db, set.id, { done: true });
    const result = await regionSets(db);
    expect(result).toHaveLength(3);
    expect(result.map((s) => s.weights)).toContainEqual({ trunk: 1, arms: 0.5 });
    expect(result.map((s) => s.weights)).toContainEqual({ legs: 1 });
    expect(result[0]?.at).toEqual(new Date("2026-11-24T07:00:00Z"));
  });
});
