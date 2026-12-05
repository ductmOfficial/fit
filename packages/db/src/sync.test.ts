import { PGlite } from "@electric-sql/pglite";
import type { Change } from "@fit/sync";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { exportBackup } from "./backup";
import { saveBodyWeight } from "./body";
import { builtinExerciseId } from "./builtin-exercises";
import { openDb, type Db } from "./client";
import { createExercise, getExercise, setExerciseArchived, updateExercise } from "./exercises";
import { syncClock, syncOutbox, workout } from "./schema";
import { saveSettings } from "./settings";
import {
  acknowledgeChanges,
  applyChanges,
  clearSyncState,
  collectChanges,
  deviceId,
  exportAggregate,
  getSyncState,
  hasOwnData,
  importAggregate,
  pendingCount,
  replaceWithSnapshot,
  setSyncState,
  snapshotChanges,
} from "./sync";
import { createTemplate, deleteTemplate, getTemplate, updateTemplate } from "./templates";
import {
  addExerciseToWorkout,
  addSet,
  finishWorkout,
  getWorkout,
  removeExerciseFromWorkout,
  startWorkout,
  updateSet,
} from "./workouts";

let phone: Db;
let laptop: Db;

beforeEach(async () => {
  phone = await openDb(new PGlite());
  laptop = await openDb(new PGlite());
});

async function outbox(db: Db) {
  return (await db.select().from(syncOutbox))
    .map((r) => `${r.aggregateType}:${r.aggregateId}`)
    .sort();
}

/** Pushes everything pending from one device and applies it on the other. */
async function sync(from: Db, to: Db, nowMs: number) {
  const out = await collectChanges(from, nowMs);
  await acknowledgeChanges(from, out.receipt);
  return applyChanges(to, out.changes, nowMs);
}

/**
 * Every row, tombstones included. Built-in exercises are seeded on each device and not synced
 * until changed, so their creation times differ and are left out.
 */
async function data(db: Db) {
  const { data: rows } = await exportBackup(db, new Date(0));
  return {
    ...rows,
    exercise: rows.exercise.map(({ createdAt, updatedAt, ...rest }) =>
      rest.builtinKey === null ? { createdAt, updatedAt, ...rest } : rest,
    ),
  };
}

describe("change capture", () => {
  it("does not record the built-in seed", async () => {
    expect(await outbox(phone)).toEqual([]);
  });

  it("records each write under its aggregate", async () => {
    const custom = await createExercise(phone, {
      name: "Belt squat",
      equipment: "machine",
      muscleGroup: "quads",
    });
    const templateId = await createTemplate(phone, {
      name: "Legs",
      items: [{ exerciseId: custom.id, targetSets: 3, repsMin: 8, repsMax: 12, restS: 90 }],
    });
    const workoutId = await startWorkout(phone);
    const itemId = await addExerciseToWorkout(phone, workoutId, custom.id);
    await saveBodyWeight(phone, "2026-11-29", 72_400);
    await saveSettings(phone, { unit: "lb" });
    expect(await outbox(phone)).toEqual(
      [
        `exercise:${custom.id}`,
        `template:${templateId}`,
        `workout:${workoutId}`,
        "body:weight:2026-11-29",
        "setting:unit",
      ].sort(),
    );

    // A set alone, and an exercise removed with its sets, still point at the workout.
    await phone.delete(syncOutbox);
    await addSet(phone, itemId);
    expect(await outbox(phone)).toEqual([`workout:${workoutId}`]);
    await phone.delete(syncOutbox);
    await removeExerciseFromWorkout(phone, itemId);
    expect(await outbox(phone)).toEqual([`workout:${workoutId}`]);
    expect(await pendingCount(phone)).toBe(1);
  });
});

describe("collecting and acknowledging", () => {
  it("stamps each change with a later clock and keeps entries changed while pushing", async () => {
    await setExerciseArchived(phone, builtinExerciseId("dip"), true);
    await saveBodyWeight(phone, "2026-11-29", 72_400);
    const out = await collectChanges(phone, 1_000);
    expect(out.changes.map((c) => c.type)).toEqual(["exercise", "body"]);
    expect((out.changes[0]?.hlc ?? "") < (out.changes[1]?.hlc ?? "")).toBe(true);
    expect(out.changes[0]?.payload).toMatchObject({
      id: builtinExerciseId("dip"),
      archivedAt: expect.any(String) as string,
    });

    // Changed again before the push finished: that entry must stay.
    await saveBodyWeight(phone, "2026-11-29", 72_000);
    await acknowledgeChanges(phone, out.receipt);
    expect(await outbox(phone)).toEqual(["body:weight:2026-11-29"]);
    expect(await getSyncState(phone, "clock")).toBe(out.changes[1]?.hlc);
  });
});

describe("applying", () => {
  it("brings every kind of aggregate across, and the receiving side records nothing", async () => {
    const custom = await createExercise(phone, {
      name: "Belt squat",
      equipment: "machine",
      muscleGroup: "quads",
    });
    const templateId = await createTemplate(phone, {
      name: "Legs",
      notes: "Belt on",
      items: [{ exerciseId: custom.id, targetSets: 3, repsMin: 8, repsMax: 12, restS: 90 }],
    });
    const workoutId = await startWorkout(phone, {
      templateId,
      now: new Date("2026-11-28T07:00:00Z"),
    });
    for (const set of (await getWorkout(phone, workoutId))?.exercises.flatMap((e) => e.sets) ??
      []) {
      await updateSet(phone, set.id, { weightG: 60_000, reps: 10, done: true });
    }
    await finishWorkout(phone, workoutId, new Date("2026-11-28T08:00:00Z"));
    await saveBodyWeight(phone, "2026-11-28", 72_400);
    await saveSettings(phone, { unit: "lb" });

    expect(await sync(phone, laptop, 5_000)).toBe(5);
    expect(await data(laptop)).toEqual(await data(phone));
    expect(await outbox(laptop)).toEqual([]);
    expect(await outbox(phone)).toEqual([]);
  });

  it("keeps the later version and deletes when told to", async () => {
    const custom = await createExercise(phone, {
      name: "Belt squat",
      equipment: "machine",
      muscleGroup: "quads",
    });
    await sync(phone, laptop, 1_000);
    await updateExercise(laptop, custom.id, { name: "Belt squat (machine)" });
    await sync(laptop, phone, 2_000);
    expect((await getExercise(phone, custom.id))?.name).toBe("Belt squat (machine)");

    // An old change arriving late loses.
    const stale: Change = {
      type: "exercise",
      id: custom.id,
      hlc: "000000000000500-000000-zzz",
      payload: {
        ...((await exportAggregate(phone, "exercise", custom.id)) as object),
        name: "Old",
      },
    };
    expect(await applyChanges(phone, [stale], 3_000)).toBe(0);

    const gone: Change = {
      type: "exercise",
      id: custom.id,
      hlc: "999999999999999-000000-zzz",
      payload: null,
    };
    expect(
      await applyChanges(phone, [gone, { type: "unknown", id: "x", hlc: gone.hlc, payload: 1 }]),
    ).toBe(1);
    expect(await getExercise(phone, custom.id)).toBeUndefined();
  });

  it("keeps an unpushed local change over an incoming one", async () => {
    await saveBodyWeight(phone, "2026-11-29", 72_400);
    await sync(phone, laptop, 1_000);
    await saveBodyWeight(laptop, "2026-11-29", 71_900);
    await saveBodyWeight(phone, "2026-11-29", 72_100);
    await sync(laptop, phone, 2_000);
    await sync(phone, laptop, 3_000);
    const weights = async (db: Db) => (await data(db)).bodyMetric.map((r) => r.value);
    expect(await weights(phone)).toEqual([72_100]);
    expect(await weights(laptop)).toEqual([72_100]);
  });

  it("replaces a template's rows and copes with a workout whose template is gone", async () => {
    const templateId = await createTemplate(phone, {
      name: "Push",
      items: [
        {
          exerciseId: builtinExerciseId("bench-press"),
          targetSets: 3,
          repsMin: 5,
          repsMax: 8,
          restS: 120,
        },
      ],
    });
    await sync(phone, laptop, 1_000);
    await updateTemplate(phone, templateId, { name: "Push", items: [] });
    await sync(phone, laptop, 2_000);
    expect((await getTemplate(laptop, templateId))?.items).toEqual([]);

    const workoutId = await startWorkout(phone, { templateId });
    const payload = await exportAggregate(phone, "workout", workoutId);
    await laptop.delete(syncClock);
    await deleteTemplate(laptop, templateId);
    await laptop.execute(`delete from workout_template where id = '${templateId}'`);
    await importAggregate(laptop, "workout", workoutId, payload);
    const [row] = await laptop.select().from(workout).where(eq(workout.id, workoutId));
    expect(row?.templateId).toBeNull();
  });

  it("exports nothing for aggregates that do not exist", async () => {
    for (const type of ["exercise", "body", "setting", "template", "workout"] as const) {
      expect(await exportAggregate(phone, type, "nope")).toBeNull();
    }
  });

  it("deletes templates and workouts sent as gone, and removes settings and weights", async () => {
    const templateId = await createTemplate(phone, { name: "Push", items: [] });
    const workoutId = await startWorkout(phone);
    await saveBodyWeight(phone, "2026-11-29", 72_400);
    await saveSettings(phone, { unit: "lb" });
    await sync(phone, laptop, 1_000);
    const late = "999999999999999-000000-zzz";
    await applyChanges(laptop, [
      { type: "template", id: templateId, hlc: late, payload: null },
      { type: "workout", id: workoutId, hlc: late, payload: null },
      { type: "body", id: "weight:2026-11-29", hlc: late, payload: null },
      { type: "setting", id: "unit", hlc: late, payload: null },
    ]);
    const rows = await data(laptop);
    expect([rows.workoutTemplate, rows.workout, rows.bodyMetric, rows.setting]).toEqual([
      [],
      [],
      [],
      [],
    ]);
  });
});

describe("snapshots", () => {
  it("lets a new device replace its data with the first device's", async () => {
    await createExercise(phone, { name: "Belt squat", equipment: "machine", muscleGroup: "quads" });
    await saveBodyWeight(phone, "2026-11-29", 72_400);
    await saveBodyWeight(laptop, "2026-11-01", 80_000);

    const snapshot = await snapshotChanges(phone, 1_000);
    expect(await outbox(phone)).toEqual([]);
    expect(snapshot.length).toBeGreaterThan(43);
    await replaceWithSnapshot(laptop, snapshot, 2_000);
    expect(await data(laptop)).toEqual(await data(phone));

    // Clocks are kept, so the same snapshot again changes nothing.
    expect(await snapshotChanges(phone, 3_000)).toEqual(snapshot);
  });
});

describe("device state", () => {
  it("creates a device id once and forgets everything else on request", async () => {
    const id = await deviceId(phone);
    expect(id).toMatch(/^[0-9a-f]{8}$/);
    expect(await deviceId(phone)).toBe(id);
    await setSyncState(phone, "lastSeq", 12);
    await setSyncState(phone, "lastSeq", 13);
    expect(await getSyncState(phone, "lastSeq")).toBe(13);
    // A string of digits stays a string.
    await setSyncState(phone, "authToken", "0123456789");
    expect(await getSyncState(phone, "authToken")).toBe("0123456789");
    await clearSyncState(phone);
    expect(await getSyncState(phone, "lastSeq")).toBeUndefined();
    expect(await deviceId(phone)).toBe(id);
  });
});

describe("hasOwnData", () => {
  it("ignores the untouched built-in library and notices anything else", async () => {
    expect(await hasOwnData(phone)).toBe(false);
    await setExerciseArchived(phone, builtinExerciseId("dip"), true);
    expect(await hasOwnData(phone)).toBe(true);
    expect(await hasOwnData(laptop)).toBe(false);
    await saveBodyWeight(laptop, "2026-11-29", 72_400);
    expect(await hasOwnData(laptop)).toBe(true);
  });
});

describe("joining in bulk", () => {
  it("keeps the latest version of each aggregate and their clocks", async () => {
    await saveBodyWeight(phone, "2026-11-29", 72_400);
    const snapshot = await snapshotChanges(phone, 1_000);
    const weight = snapshot.find((c) => c.type === "body");
    if (!weight) throw new Error("no weight");
    const newer: Change = {
      ...weight,
      hlc: "999999999999999-000000-zzz",
      payload: { ...(weight.payload as object), value: 71_000 },
    };
    const older: Change = { ...weight, hlc: "000000000000001-000000-zzz", payload: null };
    await replaceWithSnapshot(
      laptop,
      [...snapshot, newer, older, { type: "x", id: "y", hlc: "1", payload: 1 }],
      2_000,
    );
    expect((await data(laptop)).bodyMetric.map((r) => r.value)).toEqual([71_000]);
    // The stored clock is the newest, so the older version still loses afterwards.
    expect(await applyChanges(laptop, [older], 3_000)).toBe(0);
  });

  it("loads many aggregates of one table together", async () => {
    for (let i = 0; i < 30; i++) {
      await saveBodyWeight(phone, `2026-10-${String(i + 1).padStart(2, "0")}`, 72_000 + i);
    }
    const snapshot = await snapshotChanges(phone, 1_000);
    await replaceWithSnapshot(laptop, snapshot, 2_000);
    expect((await data(laptop)).bodyMetric).toHaveLength(30);
  });
});
