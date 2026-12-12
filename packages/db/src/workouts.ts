import {
  assertNonNegativeInteger,
  nextSetValues,
  prefillSets,
  progressedSets,
  recordsOf,
  suggestProgression,
  type Progression,
  type Records,
  type SetLoad,
  type SetValues,
} from "@fit/core";
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, max, ne } from "drizzle-orm";

import { newId, type DbOrTx } from "./client";
import { InvalidInputError } from "./exercises";
import {
  exercise,
  setEntry,
  workout,
  workoutExercise,
  type Exercise,
  type SetEntry,
  type Workout,
} from "./schema";
import { getSettings } from "./settings";
import { DEFAULT_REST_S, DEFAULT_TARGET_SETS, getTemplate } from "./templates";

export interface WorkoutExerciseDetail {
  readonly id: string;
  readonly position: number;
  readonly restS: number;
  readonly exercise: Exercise;
  readonly sets: readonly SetEntry[];
  /** Working sets done in the last session of this exercise, in order. */
  readonly previous: readonly SetValues[];
  /** Records from sessions that started before this workout, to spot new ones. */
  readonly recordsBefore: Records;
  /**
   * The load increase the template's rep target suggested when this workout started; only for a
   * workout in progress.
   */
  readonly progression: Progression | null;
}

export interface ExerciseSession {
  readonly workoutId: string;
  readonly startedAt: Date;
  /** Done sets, warm-ups included, in order. */
  readonly sets: readonly SetLoad[];
}

/**
 * Sessions of one exercise with at least one done set, oldest first, from workouts that are not
 * deleted. `before` keeps only workouts that started earlier.
 */
export async function exerciseSessions(
  db: DbOrTx,
  exerciseId: string,
  before?: { readonly startedAt: Date; readonly workoutId: string },
): Promise<ExerciseSession[]> {
  const rows = await db
    .select({
      workoutId: workout.id,
      startedAt: workout.startedAt,
      weightG: setEntry.weightG,
      reps: setEntry.reps,
      kind: setEntry.kind,
    })
    .from(setEntry)
    .innerJoin(workoutExercise, eq(workoutExercise.id, setEntry.workoutExerciseId))
    .innerJoin(workout, eq(workout.id, workoutExercise.workoutId))
    .where(
      and(
        eq(workoutExercise.exerciseId, exerciseId),
        isNull(workout.deletedAt),
        isNotNull(setEntry.doneAt),
        before === undefined ? undefined : lt(workout.startedAt, before.startedAt),
        before === undefined ? undefined : ne(workout.id, before.workoutId),
      ),
    )
    .orderBy(asc(workout.startedAt), asc(workoutExercise.position), asc(setEntry.position));
  const sessions: ExerciseSession[] = [];
  for (const row of rows) {
    const last = sessions.at(-1);
    const set = { weightG: row.weightG, reps: row.reps, kind: row.kind };
    if (last?.workoutId === row.workoutId) (last.sets as SetLoad[]).push(set);
    else sessions.push({ workoutId: row.workoutId, startedAt: row.startedAt, sets: [set] });
  }
  return sessions;
}

export interface WorkoutDetail {
  readonly workout: Workout;
  readonly exercises: readonly WorkoutExerciseDetail[];
}

/** Any change to a set or an exercise moves its workout's `updated_at` (ADR 0003). */
async function touchWorkout(db: DbOrTx, workoutId: string): Promise<void> {
  await db.update(workout).set({ updatedAt: new Date() }).where(eq(workout.id, workoutId));
}

/** The workout in progress (started, not finished, not deleted), if any. */
export async function getActiveWorkout(db: DbOrTx): Promise<Workout | undefined> {
  const [row] = await db
    .select()
    .from(workout)
    .where(and(isNull(workout.endedAt), isNull(workout.deletedAt)))
    .orderBy(desc(workout.startedAt))
    .limit(1);
  return row;
}

/**
 * Working sets done in the most recent other workout that has any for this exercise, in the
 * order they were logged.
 */
export async function lastSessionSets(
  db: DbOrTx,
  exerciseId: string,
  excludeWorkoutId?: string,
): Promise<SetValues[]> {
  const done = and(
    eq(workoutExercise.exerciseId, exerciseId),
    isNull(workout.deletedAt),
    isNotNull(setEntry.doneAt),
    eq(setEntry.kind, "working"),
    excludeWorkoutId === undefined ? undefined : ne(workout.id, excludeWorkoutId),
  );
  const [latest] = await db
    .select({ workoutExerciseId: workoutExercise.id })
    .from(setEntry)
    .innerJoin(workoutExercise, eq(workoutExercise.id, setEntry.workoutExerciseId))
    .innerJoin(workout, eq(workout.id, workoutExercise.workoutId))
    .where(done)
    .orderBy(desc(workout.startedAt), desc(workoutExercise.position))
    .limit(1);
  if (!latest) return [];
  return db
    .select({ weightG: setEntry.weightG, reps: setEntry.reps })
    .from(setEntry)
    .where(
      and(
        eq(setEntry.workoutExerciseId, latest.workoutExerciseId),
        isNotNull(setEntry.doneAt),
        eq(setEntry.kind, "working"),
      ),
    )
    .orderBy(asc(setEntry.position));
}

async function insertSets(db: DbOrTx, workoutExerciseId: string, values: readonly SetValues[]) {
  if (values.length === 0) return;
  await db.insert(setEntry).values(
    values.map((v, position) => ({
      id: newId(),
      workoutExerciseId,
      position,
      weightG: v.weightG,
      reps: v.reps,
    })),
  );
}

export interface StartWorkoutOptions {
  readonly templateId?: string;
  readonly now?: Date;
}

/**
 * Starts a workout, empty or from a template with its sets prefilled from the last session.
 * Only one workout runs at a time: with one in progress, returns its id instead.
 */
export async function startWorkout(db: DbOrTx, options: StartWorkoutOptions = {}): Promise<string> {
  const active = await getActiveWorkout(db);
  if (active) return active.id;
  const template = options.templateId ? await getTemplate(db, options.templateId) : undefined;
  const { unit, loadStep } = await getSettings(db);
  const id = newId();
  await db.transaction(async (tx) => {
    await tx.insert(workout).values({
      id,
      templateId: template?.id ?? null,
      startedAt: options.now ?? new Date(),
    });
    for (const [position, item] of (template?.items ?? []).entries()) {
      const workoutExerciseId = newId();
      await tx.insert(workoutExercise).values({
        id: workoutExerciseId,
        workoutId: id,
        exerciseId: item.exerciseId,
        position,
        restS: item.restS,
      });
      const previous = await lastSessionSets(tx, item.exerciseId, id);
      const target = { ...item, sets: item.targetSets };
      await insertSets(
        tx,
        workoutExerciseId,
        progressedSets(previous, target, unit, loadStep[unit]),
      );
    }
  });
  return id;
}

/** A workout with its exercises, sets and each exercise's last session, or undefined. */
export async function getWorkout(db: DbOrTx, id: string): Promise<WorkoutDetail | undefined> {
  const [row] = await db
    .select()
    .from(workout)
    .where(and(eq(workout.id, id), isNull(workout.deletedAt)));
  if (!row) return undefined;
  const exercises = await db
    .select({ item: workoutExercise, exercise })
    .from(workoutExercise)
    .innerJoin(exercise, eq(exercise.id, workoutExercise.exerciseId))
    .where(eq(workoutExercise.workoutId, id))
    .orderBy(asc(workoutExercise.position));
  const sets =
    exercises.length === 0
      ? []
      : await db
          .select()
          .from(setEntry)
          .where(
            inArray(
              setEntry.workoutExerciseId,
              exercises.map((e) => e.item.id),
            ),
          )
          .orderBy(asc(setEntry.position));
  const active = row.endedAt === null;
  const template = active && row.templateId ? await getTemplate(db, row.templateId) : undefined;
  const { unit, loadStep } = await getSettings(db);
  const details: WorkoutExerciseDetail[] = [];
  for (const { item, exercise: ex } of exercises) {
    const previous = await lastSessionSets(db, ex.id, id);
    const goal = template?.items.find((t) => t.exerciseId === ex.id);
    details.push({
      id: item.id,
      position: item.position,
      restS: item.restS,
      exercise: ex,
      sets: sets.filter((s) => s.workoutExerciseId === item.id),
      previous,
      recordsBefore: recordsOf(
        (await exerciseSessions(db, ex.id, { startedAt: row.startedAt, workoutId: id })).map(
          (session) => session.sets,
        ),
      ),
      progression: goal
        ? suggestProgression(previous, { ...goal, sets: goal.targetSets }, unit, loadStep[unit])
        : null,
    });
  }
  return { workout: row, exercises: details };
}

/** Adds an exercise at the end, with as many prefilled sets as last time (3 without history). */
export async function addExerciseToWorkout(
  db: DbOrTx,
  workoutId: string,
  exerciseId: string,
  restS = DEFAULT_REST_S,
): Promise<string> {
  const id = newId();
  await db.transaction(async (tx) => {
    const [last] = await tx
      .select({ value: max(workoutExercise.position) })
      .from(workoutExercise)
      .where(eq(workoutExercise.workoutId, workoutId));
    await tx.insert(workoutExercise).values({
      id,
      workoutId,
      exerciseId,
      position: (last?.value ?? -1) + 1,
      restS,
    });
    const previous = await lastSessionSets(tx, exerciseId, workoutId);
    await insertSets(tx, id, prefillSets(previous, previous.length || DEFAULT_TARGET_SETS));
    await touchWorkout(tx, workoutId);
  });
  return id;
}

export async function removeExerciseFromWorkout(db: DbOrTx, workoutExerciseId: string) {
  const [row] = await db
    .delete(workoutExercise)
    .where(eq(workoutExercise.id, workoutExerciseId))
    .returning({ workoutId: workoutExercise.workoutId });
  if (row) await touchWorkout(db, row.workoutId);
}

async function parentsOfSet(db: DbOrTx, setId: string) {
  const [row] = await db
    .select({ workoutId: workoutExercise.workoutId, workoutExerciseId: workoutExercise.id })
    .from(setEntry)
    .innerJoin(workoutExercise, eq(workoutExercise.id, setEntry.workoutExerciseId))
    .where(eq(setEntry.id, setId));
  return row;
}

/** Adds a set after the last one, copying its load and reps. */
export async function addSet(db: DbOrTx, workoutExerciseId: string): Promise<string> {
  const id = newId();
  await db.transaction(async (tx) => {
    const [parent] = await tx
      .select()
      .from(workoutExercise)
      .where(eq(workoutExercise.id, workoutExerciseId));
    if (!parent) throw new InvalidInputError("workoutExerciseId", "no such workout exercise");
    const sets = await tx
      .select()
      .from(setEntry)
      .where(eq(setEntry.workoutExerciseId, workoutExerciseId))
      .orderBy(asc(setEntry.position));
    const previous = await lastSessionSets(tx, parent.exerciseId, parent.workoutId);
    const values = nextSetValues(sets, previous);
    await tx.insert(setEntry).values({
      id,
      workoutExerciseId,
      position: (sets.at(-1)?.position ?? -1) + 1,
      weightG: values.weightG,
      reps: values.reps,
    });
    await touchWorkout(tx, parent.workoutId);
  });
  return id;
}

export interface SetPatch {
  readonly weightG?: number;
  readonly reps?: number;
  readonly rpeX10?: number | null;
  readonly kind?: SetEntry["kind"];
  /** Marks the set done now (`true`) or not done (`false`). */
  readonly done?: boolean;
}

export async function updateSet(db: DbOrTx, setId: string, patch: SetPatch): Promise<void> {
  if (patch.weightG !== undefined) assertNonNegativeInteger(patch.weightG, "weightG");
  if (patch.reps !== undefined) assertNonNegativeInteger(patch.reps, "reps");
  const parents = await parentsOfSet(db, setId);
  if (!parents) return;
  await db
    .update(setEntry)
    .set({
      ...(patch.weightG !== undefined && { weightG: patch.weightG }),
      ...(patch.reps !== undefined && { reps: patch.reps }),
      ...(patch.rpeX10 !== undefined && { rpeX10: patch.rpeX10 }),
      ...(patch.kind !== undefined && { kind: patch.kind }),
      ...(patch.done !== undefined && { doneAt: patch.done ? new Date() : null }),
    })
    .where(eq(setEntry.id, setId));
  await touchWorkout(db, parents.workoutId);
}

export async function removeSet(db: DbOrTx, setId: string): Promise<void> {
  const parents = await parentsOfSet(db, setId);
  if (!parents) return;
  await db.delete(setEntry).where(eq(setEntry.id, setId));
  await touchWorkout(db, parents.workoutId);
}

export interface FinishResult {
  /** True when nothing was done, so the workout was discarded instead of saved. */
  readonly discarded: boolean;
}

/**
 * Ends a workout. Sets not marked done were not performed and are removed, then exercises left
 * without sets; a workout with nothing done is discarded.
 */
export async function finishWorkout(
  db: DbOrTx,
  id: string,
  endedAt: Date = new Date(),
): Promise<FinishResult> {
  return db.transaction(async (tx) => {
    const items = await tx
      .select({ id: workoutExercise.id })
      .from(workoutExercise)
      .where(eq(workoutExercise.workoutId, id));
    const itemIds = items.map((i) => i.id);
    if (itemIds.length > 0) {
      await tx
        .delete(setEntry)
        .where(and(inArray(setEntry.workoutExerciseId, itemIds), isNull(setEntry.doneAt)));
    }
    const kept =
      itemIds.length === 0
        ? []
        : await tx
            .selectDistinct({ id: setEntry.workoutExerciseId })
            .from(setEntry)
            .where(inArray(setEntry.workoutExerciseId, itemIds));
    const keptIds = new Set(kept.map((k) => k.id));
    const empty = itemIds.filter((itemId) => !keptIds.has(itemId));
    if (empty.length > 0)
      await tx.delete(workoutExercise).where(inArray(workoutExercise.id, empty));
    if (keptIds.size === 0) {
      await tx.update(workout).set({ deletedAt: endedAt, endedAt }).where(eq(workout.id, id));
      return { discarded: true };
    }
    await tx.update(workout).set({ endedAt }).where(eq(workout.id, id));
    return { discarded: false };
  });
}

/** Throws a workout away as a tombstone (ADR 0003). */
export async function discardWorkout(db: DbOrTx, id: string): Promise<void> {
  await db.update(workout).set({ deletedAt: new Date() }).where(eq(workout.id, id));
}

export async function getSet(db: DbOrTx, setId: string): Promise<SetEntry | undefined> {
  const [row] = await db.select().from(setEntry).where(eq(setEntry.id, setId));
  return row;
}
