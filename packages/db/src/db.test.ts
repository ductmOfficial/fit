import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { BUILTIN_EXERCISES, builtinExerciseId } from "./builtin-exercises";
import { createDb, newId, type Db } from "./client";
import { listExercises } from "./exercises";
import { MIGRATIONS, migrate } from "./migrate";
import {
  bodyMetric,
  exercise,
  setEntry,
  templateExercise,
  workout,
  workoutExercise,
  workoutTemplate,
} from "./schema";
import { ensureSeed } from "./seed";
import { memoryDb } from "./test-utils";

let client: PGlite;
let db: Db;

beforeEach(async () => {
  ({ client, db } = await memoryDb());
});

/** Postgres error code of a rejected promise (`23001` restrict, `23505` unique, `23514` check). */
async function pgCode(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    // Drizzle wraps driver errors; the Postgres code sits on the cause.
    const e = error as { code?: string; cause?: { code?: string } };
    return e.cause?.code ?? e.code;
  }
}

async function logWorkout(exerciseId: string) {
  const workoutId = newId();
  const workoutExerciseId = newId();
  await db.insert(workout).values({ id: workoutId, startedAt: new Date("2026-11-29T07:00:00Z") });
  await db
    .insert(workoutExercise)
    .values({ id: workoutExerciseId, workoutId, exerciseId, position: 0 });
  await db.insert(setEntry).values({
    id: newId(),
    workoutExerciseId,
    position: 0,
    weightG: 100_000,
    reps: 5,
    rpeX10: 85,
  });
  return { workoutId, workoutExerciseId };
}

describe("migrate", () => {
  it("applies every migration once and records it", async () => {
    const fresh = new PGlite();
    expect(await migrate(fresh)).toEqual(MIGRATIONS.map((m) => m.tag));
    expect(await migrate(fresh)).toEqual([]);
    const { rows } = await fresh.query<{ tag: string }>("select tag from __fit_migrations");
    expect(rows.map((r) => r.tag)).toEqual(MIGRATIONS.map((m) => m.tag));
  });

  it("rolls back a migration that fails", async () => {
    const fresh = new PGlite();
    const broken = [{ tag: "9999_broken", sql: "create table t (id int); select 1/0;" }];
    await expect(migrate(fresh, broken)).rejects.toThrow();
    const { rows } = await fresh.query("select to_regclass('t') as t");
    expect(rows).toEqual([{ t: null }]);
  });
});

describe("seed", () => {
  it("inserts the built-in library with fixed ids", async () => {
    const rows = await db.select().from(exercise);
    expect(rows).toHaveLength(BUILTIN_EXERCISES.length);
    const squat = rows.find((r) => r.builtinKey === "back-squat");
    expect(squat).toMatchObject({ id: builtinExerciseId("back-squat"), name: "Back squat" });
  });

  it("is idempotent and keeps the user's changes", async () => {
    const id = builtinExerciseId("dip");
    await db.update(exercise).set({ archivedAt: new Date() }).where(eq(exercise.id, id));
    expect(await ensureSeed(db)).toBe(0);
    const [dip] = await db.select().from(exercise).where(eq(exercise.id, id));
    expect(dip?.archivedAt).toBeInstanceOf(Date);
  });

  it("fills in a built-in that is missing", async () => {
    await db.delete(exercise).where(eq(exercise.id, builtinExerciseId("ab-wheel")));
    expect(await ensureSeed(db)).toBe(1);
  });
});

describe("listExercises", () => {
  it("sorts by name and hides archived and deleted rows", async () => {
    const all = await listExercises(db);
    expect(all).toHaveLength(BUILTIN_EXERCISES.length);
    expect(all.map((e) => e.name)).toEqual(
      [...all.map((e) => e.name)].sort((a, b) => (a < b ? -1 : 1)),
    );

    await db
      .update(exercise)
      .set({ archivedAt: new Date() })
      .where(eq(exercise.id, builtinExerciseId("dip")));
    await db
      .update(exercise)
      .set({ deletedAt: new Date() })
      .where(eq(exercise.id, builtinExerciseId("push-up")));

    const visible = await listExercises(db);
    expect(visible).toHaveLength(BUILTIN_EXERCISES.length - 2);
    const withArchived = await listExercises(db, { includeArchived: true });
    expect(withArchived.map((e) => e.builtinKey)).toContain("dip");
    expect(withArchived.map((e) => e.builtinKey)).not.toContain("push-up");
  });

  it("works inside a transaction", async () => {
    const count = await db.transaction(async (tx) => (await listExercises(tx)).length);
    expect(count).toBe(BUILTIN_EXERCISES.length);
  });
});

describe("schema rules", () => {
  it("bumps updated_at when a row changes", async () => {
    const id = builtinExerciseId("deadlift");
    const [before] = await db.select().from(exercise).where(eq(exercise.id, id));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await db.update(exercise).set({ name: "Conventional deadlift" }).where(eq(exercise.id, id));
    const [after] = await db.select().from(exercise).where(eq(exercise.id, id));
    const beforeMs = before?.updatedAt.getTime() ?? Number.POSITIVE_INFINITY;
    expect(after?.updatedAt.getTime() ?? 0).toBeGreaterThan(beforeMs);
  });

  it("deletes a workout with its exercises and sets", async () => {
    const { workoutId } = await logWorkout(builtinExerciseId("bench-press"));
    await db.delete(workout).where(eq(workout.id, workoutId));
    expect(await db.select().from(workoutExercise)).toEqual([]);
    expect(await db.select().from(setEntry)).toEqual([]);
  });

  it("refuses to delete an exercise that has history", async () => {
    const id = builtinExerciseId("bench-press");
    await logWorkout(id);
    expect(await pgCode(db.delete(exercise).where(eq(exercise.id, id)))).toBe("23001");
  });

  it("keeps a workout when its template goes away", async () => {
    const templateId = newId();
    await db.insert(workoutTemplate).values({ id: templateId, name: "Push" });
    await db.insert(templateExercise).values({
      id: newId(),
      templateId,
      exerciseId: builtinExerciseId("bench-press"),
      position: 0,
      repsMin: 5,
      repsMax: 8,
    });
    const workoutId = newId();
    await db.insert(workout).values({ id: workoutId, templateId, startedAt: new Date() });
    await db.delete(workoutTemplate).where(eq(workoutTemplate.id, templateId));
    const [kept] = await db.select().from(workout).where(eq(workout.id, workoutId));
    expect(kept?.templateId).toBeNull();
    expect(await db.select().from(templateExercise)).toEqual([]);
  });

  it("rejects out-of-range measurements", async () => {
    const { workoutExerciseId } = await logWorkout(builtinExerciseId("deadlift"));
    const set = (values: Partial<typeof setEntry.$inferInsert>) =>
      db.insert(setEntry).values({ id: newId(), workoutExerciseId, position: 1, ...values });

    expect(await pgCode(set({ weightG: -1 }))).toBe("23514");
    expect(await pgCode(set({ reps: -1 }))).toBe("23514");
    expect(await pgCode(set({ rpeX10: 82 }))).toBe("23514");
    expect(await pgCode(set({ rpeX10: 5 }))).toBe("23514");
    expect(await pgCode(set({ durationS: -1 }))).toBe("23514");
    expect(await pgCode(set({ distanceM: -1 }))).toBe("23514");
    expect(await pgCode(set({ rpeX10: 100, durationS: 60, distanceM: 400 }))).toBeUndefined();
  });

  it("rejects a workout that ends before it starts", async () => {
    const insert = db.insert(workout).values({
      id: newId(),
      startedAt: new Date("2026-11-29T08:00:00Z"),
      endedAt: new Date("2026-11-29T07:00:00Z"),
    });
    expect(await pgCode(insert)).toBe("23514");
  });

  it("rejects template targets that make no sense", async () => {
    const templateId = newId();
    await db.insert(workoutTemplate).values({ id: templateId, name: "Legs" });
    const row = (values: Partial<typeof templateExercise.$inferInsert>) =>
      db.insert(templateExercise).values({
        id: newId(),
        templateId,
        exerciseId: builtinExerciseId("back-squat"),
        position: 0,
        ...values,
      });
    expect(await pgCode(row({ targetSets: 0 }))).toBe("23514");
    expect(await pgCode(row({ repsMin: 10, repsMax: 5 }))).toBe("23514");
    expect(await pgCode(row({ restS: -5 }))).toBe("23514");
    expect(await pgCode(row({ repsMin: 5, repsMax: null }))).toBeUndefined();
  });

  it("rejects empty or overlong names", async () => {
    const base = { equipment: "other", muscleGroup: "core" } as const;
    expect(await pgCode(db.insert(exercise).values({ id: newId(), name: "", ...base }))).toBe(
      "23514",
    );
    expect(
      await pgCode(db.insert(workoutTemplate).values({ id: newId(), name: "x".repeat(81) })),
    ).toBe("23514");
  });

  it("keeps one body metric per day and kind, with a positive value", async () => {
    const day = { measuredOn: "2026-11-29", kind: "weight" } as const;
    await db.insert(bodyMetric).values({ id: "weight:2026-11-29", value: 72_400, ...day });
    expect(await pgCode(db.insert(bodyMetric).values({ id: newId(), value: 72_000, ...day }))).toBe(
      "23505",
    );
    expect(
      await pgCode(
        db
          .insert(bodyMetric)
          .values({ id: "weight:2026-11-30", ...day, measuredOn: "2026-11-30", value: 0 }),
      ),
    ).toBe("23514");
  });

  it("creates distinct random ids", () => {
    expect(newId()).toMatch(/^[0-9a-f-]{36}$/);
    expect(newId()).not.toBe(newId());
  });

  it("opens an existing client without migrating twice", async () => {
    expect(await migrate(client)).toEqual([]);
    expect(createDb(client)).toBeDefined();
  });
});
