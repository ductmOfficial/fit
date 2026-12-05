import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";

import { BACKUP_VERSION, BackupError, exportBackup, parseBackup, restoreBackup } from "./backup";
import { saveBodyWeight } from "./body";
import { builtinExerciseId } from "./builtin-exercises";
import { openDb, type Db } from "./client";
import { createExercise, listExercises, setExerciseArchived } from "./exercises";
import { saveSettings } from "./settings";
import { createTemplate, deleteTemplate } from "./templates";
import { memoryDb } from "./test-utils";
import {
  addExerciseToWorkout,
  finishWorkout,
  getWorkout,
  startWorkout,
  updateSet,
} from "./workouts";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

async function fillWithData() {
  const custom = await createExercise(db, {
    name: "Belt squat",
    equipment: "machine",
    muscleGroup: "quads",
  });
  await setExerciseArchived(db, builtinExerciseId("dip"), true);
  const templateId = await createTemplate(db, {
    name: "Legs",
    notes: "Belt on",
    items: [{ exerciseId: custom.id, targetSets: 3, repsMin: 8, repsMax: 12, restS: 90 }],
  });
  const gone = await createTemplate(db, { name: "Old", items: [] });
  await deleteTemplate(db, gone);
  const id = await startWorkout(db, { templateId, now: new Date("2026-11-28T07:00:00Z") });
  await addExerciseToWorkout(db, id, builtinExerciseId("bench-press"));
  for (const set of (await getWorkout(db, id))?.exercises.flatMap((e) => e.sets) ?? []) {
    await updateSet(db, set.id, { weightG: 100_000, reps: 5, rpeX10: 80, done: true });
  }
  await finishWorkout(db, id, new Date("2026-11-28T08:00:00Z"));
  await saveBodyWeight(db, "2026-11-28", 72_400);
  await saveSettings(db, { unit: "lb" });
}

describe("backup", () => {
  it("restores into an empty database exactly as exported", async () => {
    await fillWithData();
    const backup = await exportBackup(db, new Date("2026-11-29T10:00:00Z"));
    expect(backup).toMatchObject({
      app: "fit",
      version: BACKUP_VERSION,
      exportedAt: "2026-11-29T10:00:00.000Z",
    });

    const target = await openDb(new PGlite());
    await restoreBackup(target, parseBackup(JSON.parse(JSON.stringify(backup))));
    expect(await exportBackup(target, new Date("2026-11-29T10:00:00Z"))).toEqual(backup);
  });

  it("replaces the data that was there", async () => {
    const empty = await exportBackup(db);
    await fillWithData();
    await restoreBackup(db, empty);
    expect((await listExercises(db)).map((e) => e.name)).not.toContain("Belt squat");
    expect(await exportBackup(db, new Date(empty.exportedAt))).toEqual(empty);
  });

  it("rejects files that are not backups or have an unknown version", () => {
    expect(() => parseBackup(null)).toThrow(
      expect.objectContaining({ reason: "not-a-backup" }) as BackupError,
    );
    expect(() => parseBackup({ app: "other" })).toThrow(BackupError);
    expect(() => parseBackup({ app: "fit", version: 99 })).toThrow(
      expect.objectContaining({ reason: "unknown-version" }) as BackupError,
    );
    expect(() => parseBackup({ app: "fit", version: 1, exportedAt: "x", data: {} })).toThrow(
      expect.objectContaining({ reason: "invalid-data" }) as BackupError,
    );
  });

  it("reads a version 1 file, which has no body metric tables", async () => {
    await fillWithData();
    const current = await exportBackup(db, new Date("2026-11-29T10:00:00Z"));
    const { bodyScan, bodyScanSegment, bloodPressure, ...oldTables } = current.data;
    expect([bodyScan, bodyScanSegment, bloodPressure]).toEqual([[], [], []]);
    const parsed = parseBackup({ ...current, version: 1, data: oldTables });
    expect(parsed.version).toBe(BACKUP_VERSION);
    expect(parsed.data.bodyScan).toEqual([]);
    const target = await openDb(new PGlite());
    await restoreBackup(target, parsed);
    expect(await exportBackup(target, new Date("2026-11-29T10:00:00Z"))).toEqual(current);
  });

  it("changes nothing when a row is rejected", async () => {
    await fillWithData();
    const before = await exportBackup(db, new Date("2026-11-29T10:00:00Z"));
    const broken = structuredClone(before);
    broken.data.setEntry.push({ ...broken.data.setEntry[0], id: "bad", reps: -1 });
    await expect(restoreBackup(db, broken)).rejects.toMatchObject({ reason: "invalid-data" });
    expect(await exportBackup(db, new Date("2026-11-29T10:00:00Z"))).toEqual(before);
  });
});
