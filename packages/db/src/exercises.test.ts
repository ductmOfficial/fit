import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { builtinExerciseId } from "./builtin-exercises";
import { newId, type Db } from "./client";
import {
  ExerciseInUseError,
  InvalidInputError,
  cleanName,
  createExercise,
  deleteExercise,
  exerciseInUse,
  getExercise,
  listExercises,
  setExerciseArchived,
  updateExercise,
} from "./exercises";
import { exercise, templateExercise, workout, workoutExercise, workoutTemplate } from "./schema";
import { memoryDb } from "./test-utils";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

const zercher = { name: "  Zercher   squat ", equipment: "barbell", muscleGroup: "quads" } as const;

describe("cleanName", () => {
  it("trims and collapses spaces", () => {
    expect(cleanName("  Paused   bench ")).toBe("Paused bench");
  });

  it("rejects empty and overlong names", () => {
    expect(() => cleanName("   ")).toThrow(InvalidInputError);
    expect(() => cleanName("x".repeat(81))).toThrow(/longer than 80/);
    expect(cleanName("x".repeat(80))).toHaveLength(80);
  });
});

describe("custom exercises", () => {
  it("creates one with a cleaned name and a random id", async () => {
    const created = await createExercise(db, zercher);
    expect(created).toMatchObject({ name: "Zercher squat", builtinKey: null, kind: "strength" });
    expect(created.id).not.toMatch(/^builtin:/);
    expect(await getExercise(db, created.id)).toEqual(created);
  });

  it("updates only the fields given", async () => {
    const created = await createExercise(db, { ...zercher, kind: "strength" });
    await updateExercise(db, created.id, { name: "Zercher box squat" });
    await updateExercise(db, created.id, { equipment: "other", muscleGroup: "glutes" });
    await updateExercise(db, created.id, { kind: "cardio" });
    expect(await getExercise(db, created.id)).toMatchObject({
      name: "Zercher box squat",
      equipment: "other",
      muscleGroup: "glutes",
      kind: "cardio",
    });
  });

  it("archives and restores", async () => {
    const created = await createExercise(db, zercher);
    await setExerciseArchived(db, created.id, true);
    expect((await listExercises(db)).map((e) => e.id)).not.toContain(created.id);
    expect((await getExercise(db, created.id))?.archivedAt).toBeInstanceOf(Date);
    await setExerciseArchived(db, created.id, false);
    expect((await listExercises(db)).map((e) => e.id)).toContain(created.id);
  });

  it("deletes an unused custom exercise as a tombstone", async () => {
    const created = await createExercise(db, zercher);
    await deleteExercise(db, created.id);
    expect(await getExercise(db, created.id)).toBeUndefined();
    const [row] = await db.select().from(exercise).where(eq(exercise.id, created.id));
    expect(row?.deletedAt).toBeInstanceOf(Date);
    await expect(deleteExercise(db, created.id)).resolves.toBeUndefined();
  });

  it("refuses to delete a built-in exercise", async () => {
    await expect(deleteExercise(db, builtinExerciseId("dip"))).rejects.toThrow(ExerciseInUseError);
  });

  it("refuses to delete an exercise used in a workout or a template", async () => {
    const inWorkout = await createExercise(db, zercher);
    const inTemplate = await createExercise(db, { ...zercher, name: "Belt squat" });
    const workoutId = newId();
    await db.insert(workout).values({ id: workoutId, startedAt: new Date() });
    await db
      .insert(workoutExercise)
      .values({ id: newId(), workoutId, exerciseId: inWorkout.id, position: 0 });
    const templateId = newId();
    await db.insert(workoutTemplate).values({ id: templateId, name: "Legs" });
    await db
      .insert(templateExercise)
      .values({ id: newId(), templateId, exerciseId: inTemplate.id, position: 0 });

    expect(await exerciseInUse(db, inWorkout.id)).toBe(true);
    expect(await exerciseInUse(db, inTemplate.id)).toBe(true);
    await expect(deleteExercise(db, inWorkout.id)).rejects.toThrow(ExerciseInUseError);
    await expect(deleteExercise(db, inTemplate.id)).rejects.toThrow(ExerciseInUseError);
  });

  it("rejects an empty name before it reaches the database", async () => {
    await expect(createExercise(db, { ...zercher, name: " " })).rejects.toMatchObject({
      field: "name",
    });
  });
});
