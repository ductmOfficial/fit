import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { builtinExerciseId } from "./builtin-exercises";
import type { Db } from "./client";
import { InvalidInputError } from "./exercises";
import { setEntry, workout } from "./schema";
import { saveSettings } from "./settings";
import { createTemplate } from "./templates";
import { memoryDb } from "./test-utils";
import {
  addExerciseToWorkout,
  addSet,
  discardWorkout,
  exerciseSessions,
  finishWorkout,
  getActiveWorkout,
  getWorkout,
  lastSessionSets,
  removeExerciseFromWorkout,
  removeSet,
  startWorkout,
  updateSet,
} from "./workouts";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

const bench = builtinExerciseId("bench-press");
const dip = builtinExerciseId("dip");

async function pushTemplate() {
  return createTemplate(db, {
    name: "Push",
    items: [
      { exerciseId: bench, targetSets: 3, repsMin: 5, repsMax: 8, restS: 180 },
      { exerciseId: dip, targetSets: 2, repsMin: null, repsMax: null, restS: 90 },
    ],
  });
}

async function detail(id: string) {
  const found = await getWorkout(db, id);
  if (!found) throw new Error("workout not found");
  return found;
}

/** Logs one finished bench session with the given sets (load in kg). */
async function benchSession(sets: [number, number][], day: string) {
  const id = await startWorkout(db, { now: new Date(`${day}T07:00:00Z`) });
  await addExerciseToWorkout(db, id, bench);
  const [item] = (await detail(id)).exercises;
  if (!item) throw new Error("no exercise");
  for (const set of item.sets) await removeSet(db, set.id);
  for (const [kg, reps] of sets) {
    const setId = await addSet(db, item.id);
    await updateSet(db, setId, { weightG: kg * 1000, reps, done: true });
  }
  await finishWorkout(db, id, new Date(`${day}T08:00:00Z`));
  return id;
}

describe("starting a workout", () => {
  it("starts empty", async () => {
    const id = await startWorkout(db);
    const started = await detail(id);
    expect(started.workout).toMatchObject({ templateId: null, endedAt: null });
    expect(started.exercises).toEqual([]);
    expect((await getActiveWorkout(db))?.id).toBe(id);
  });

  it("returns the workout in progress instead of starting a second one", async () => {
    const first = await startWorkout(db);
    expect(await startWorkout(db)).toBe(first);
  });

  it("copies a template's exercises, rest and targets", async () => {
    const id = await startWorkout(db, { templateId: await pushTemplate() });
    const { exercises } = await detail(id);
    expect(exercises.map((e) => [e.exercise.builtinKey, e.restS, e.sets.length])).toEqual([
      ["bench-press", 180, 3],
      ["dip", 90, 2],
    ]);
    // No history yet: the top of the rep range, no load.
    expect(exercises[0]?.sets.map((s) => [s.weightG, s.reps, s.doneAt])).toEqual([
      [0, 8, null],
      [0, 8, null],
      [0, 8, null],
    ]);
  });

  it("prefills sets from the last session", async () => {
    await benchSession(
      [
        [100, 5],
        [100, 5],
        [100, 4],
      ],
      "2026-11-20",
    );
    await benchSession([[102.5, 5]], "2026-11-24");
    const id = await startWorkout(db, { templateId: await pushTemplate() });
    const [benchItem] = (await detail(id)).exercises;
    expect(benchItem?.previous).toEqual([{ weightG: 102_500, reps: 5 }]);
    expect(benchItem?.sets.map((s) => s.weightG)).toEqual([102_500, 102_500, 102_500]);
    expect(benchItem?.progression).toBeNull();
  });

  it("adds a load step when every set reached the top of the rep range", async () => {
    const sessions = [
      [100, 8],
      [100, 8],
      [100, 9],
    ] satisfies [number, number][];
    await benchSession(sessions, "2026-11-20");
    await saveSettings(db, { loadStep: { kg: 5, lb: 5 } });
    const id = await startWorkout(db, { templateId: await pushTemplate() });
    const [benchItem, dipItem] = (await detail(id)).exercises;
    expect(benchItem?.sets.map((s) => [s.weightG, s.reps])).toEqual([
      [105_000, 5],
      [105_000, 5],
      [105_000, 5],
    ]);
    expect(benchItem?.progression).toEqual({ fromG: 100_000, toG: 105_000, reps: 8, nextReps: 5 });
    // No rep target, no suggestion.
    expect(dipItem?.progression).toBeNull();

    const [first] = benchItem?.sets ?? [];
    if (first) await updateSet(db, first.id, { done: true });
    await finishWorkout(db, id, new Date());
    expect((await detail(id)).exercises[0]?.progression).toBeNull();
  });
});

describe("last session", () => {
  it("ignores warm-ups, undone sets, deleted workouts and the current one", async () => {
    const old = await benchSession([[90, 5]], "2026-11-10");
    const deleted = await benchSession([[200, 1]], "2026-11-12");
    await discardWorkout(db, deleted);
    const current = await startWorkout(db, { now: new Date("2026-11-13T07:00:00Z") });
    const itemId = await addExerciseToWorkout(db, current, bench);
    const warmup = await addSet(db, itemId);
    await updateSet(db, warmup, { kind: "warmup", weightG: 40_000, done: true });

    expect(await lastSessionSets(db, bench, current)).toEqual([{ weightG: 90_000, reps: 5 }]);
    expect(await lastSessionSets(db, dip)).toEqual([]);
    expect(old).toBeTypeOf("string");
  });
});

describe("logging sets", () => {
  it("adds exercises with sets from history or three empty ones", async () => {
    await benchSession(
      [
        [100, 5],
        [100, 5],
      ],
      "2026-11-20",
    );
    const id = await startWorkout(db);
    await addExerciseToWorkout(db, id, bench, 150);
    await addExerciseToWorkout(db, id, dip);
    const { exercises } = await detail(id);
    expect(exercises.map((e) => [e.position, e.restS, e.sets.length])).toEqual([
      [0, 150, 2],
      [1, 120, 3],
    ]);
  });

  it("adds a set that copies the last one", async () => {
    const id = await startWorkout(db);
    const itemId = await addExerciseToWorkout(db, id, dip);
    const [first] = (await detail(id)).exercises[0]?.sets ?? [];
    if (!first) throw new Error("no set");
    await updateSet(db, first.id, { weightG: 10_000, reps: 12 });
    for (const set of (await detail(id)).exercises[0]?.sets.slice(1) ?? []) {
      await removeSet(db, set.id);
    }
    await addSet(db, itemId);
    const sets = (await detail(id)).exercises[0]?.sets ?? [];
    expect(sets.map((s) => [s.position, s.weightG, s.reps])).toEqual([
      [0, 10_000, 12],
      [1, 10_000, 12],
    ]);
  });

  it("updates load, reps, RPE, kind and done state, and moves the workout's updated_at", async () => {
    const id = await startWorkout(db);
    await addExerciseToWorkout(db, id, bench);
    const before = (await detail(id)).workout.updatedAt;
    const [set] = (await detail(id)).exercises[0]?.sets ?? [];
    if (!set) throw new Error("no set");
    await new Promise((resolve) => setTimeout(resolve, 5));
    await updateSet(db, set.id, {
      weightG: 60_000,
      reps: 10,
      rpeX10: 75,
      kind: "warmup",
      done: true,
    });
    let [after] = (await detail(id)).exercises[0]?.sets ?? [];
    expect(after).toMatchObject({ weightG: 60_000, reps: 10, rpeX10: 75, kind: "warmup" });
    expect(after?.doneAt).toBeInstanceOf(Date);
    expect((await detail(id)).workout.updatedAt.getTime()).toBeGreaterThan(before.getTime());

    await updateSet(db, set.id, { done: false, rpeX10: null });
    [after] = (await detail(id)).exercises[0]?.sets ?? [];
    expect(after).toMatchObject({ doneAt: null, rpeX10: null });
  });

  it("rejects loads and reps that are not whole numbers", async () => {
    const id = await startWorkout(db);
    await addExerciseToWorkout(db, id, bench);
    const [set] = (await detail(id)).exercises[0]?.sets ?? [];
    if (!set) throw new Error("no set");
    await expect(updateSet(db, set.id, { weightG: 1.5 })).rejects.toThrow(RangeError);
    await expect(updateSet(db, set.id, { reps: -1 })).rejects.toThrow(RangeError);
  });

  it("ignores changes to sets that no longer exist", async () => {
    await expect(updateSet(db, "gone", { reps: 5 })).resolves.toBeUndefined();
    await expect(removeSet(db, "gone")).resolves.toBeUndefined();
    await expect(removeExerciseFromWorkout(db, "gone")).resolves.toBeUndefined();
    await expect(addSet(db, "gone")).rejects.toThrow(InvalidInputError);
  });

  it("removes an exercise with its sets", async () => {
    const id = await startWorkout(db);
    const itemId = await addExerciseToWorkout(db, id, bench);
    await removeExerciseFromWorkout(db, itemId);
    expect((await detail(id)).exercises).toEqual([]);
    expect(await db.select().from(setEntry)).toEqual([]);
  });
});

describe("finishing", () => {
  it("keeps done sets, drops the rest and exercises left empty", async () => {
    // Start before the fixed end time, whatever the time of day the test runs.
    const id = await startWorkout(db, {
      templateId: await pushTemplate(),
      now: new Date("2026-11-29T08:00:00Z"),
    });
    const [benchItem] = (await detail(id)).exercises;
    const [first] = benchItem?.sets ?? [];
    if (!first) throw new Error("no set");
    await updateSet(db, first.id, { weightG: 100_000, reps: 5, done: true });

    const ended = new Date("2026-11-29T09:00:00Z");
    expect(await finishWorkout(db, id, ended)).toEqual({ discarded: false });
    const finished = await detail(id);
    expect(finished.workout.endedAt).toEqual(ended);
    expect(finished.exercises.map((e) => [e.exercise.builtinKey, e.sets.length])).toEqual([
      ["bench-press", 1],
    ]);
    expect(await getActiveWorkout(db)).toBeUndefined();
  });

  it("discards a workout with nothing done", async () => {
    const id = await startWorkout(db, { templateId: await pushTemplate() });
    expect(await finishWorkout(db, id)).toEqual({ discarded: true });
    expect(await getWorkout(db, id)).toBeUndefined();
    const empty = await startWorkout(db);
    expect(await finishWorkout(db, empty)).toEqual({ discarded: true });
  });

  it("discards a workout in progress as a tombstone", async () => {
    const id = await startWorkout(db);
    await discardWorkout(db, id);
    expect(await getActiveWorkout(db)).toBeUndefined();
    const [row] = await db.select().from(workout).where(eq(workout.id, id));
    expect(row?.deletedAt).toBeInstanceOf(Date);
  });
});

describe("exercise sessions and records", () => {
  it("lists sessions oldest first and computes records before a workout", async () => {
    await benchSession(
      [
        [100, 5],
        [100, 5],
      ],
      "2026-11-20",
    );
    await benchSession([[105, 3]], "2026-11-24");
    const sessions = await exerciseSessions(db, bench);
    expect(sessions.map((s) => s.sets.map((set) => set.weightG))).toEqual([
      [100_000, 100_000],
      [105_000],
    ]);

    const current = await startWorkout(db, { now: new Date("2026-11-28T07:00:00Z") });
    await addExerciseToWorkout(db, current, bench);
    const [item] = (await detail(current)).exercises;
    expect(item?.recordsBefore).toEqual({
      heaviestG: 105_000,
      bestOneRepMaxG: 116_667,
      bestSessionVolume: 1_000_000,
    });

    // A past workout only compares with what came before it.
    const [first] = (await listFirst()).exercises;
    expect(first?.recordsBefore.heaviestG).toBeNull();
  });
});

async function listFirst() {
  const [oldest] = await exerciseSessions(db, bench);
  if (!oldest) throw new Error("no sessions");
  return detail(oldest.workoutId);
}
