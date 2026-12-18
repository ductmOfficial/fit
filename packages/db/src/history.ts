import { totalVolume, type SetKind, type WeightedSet } from "@fit/core";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";

import { exerciseRegionWeights } from "./builtin-exercises";
import type { DbOrTx } from "./client";
import {
  exercise,
  setEntry,
  workout,
  workoutExercise,
  workoutTemplate,
  type MuscleGroup,
} from "./schema";

export interface WorkoutSummary {
  readonly id: string;
  readonly startedAt: Date;
  readonly endedAt: Date;
  readonly templateName: string | null;
  readonly exerciseCount: number;
  /** Working sets; warm-ups are listed in the detail only. */
  readonly setCount: number;
  /** Load × reps over working sets, in gram-reps. */
  readonly volume: number;
}

/** Finished workouts, newest first, with their totals. */
export async function listWorkoutSummaries(db: DbOrTx): Promise<WorkoutSummary[]> {
  const rows = await db
    .select({
      id: workout.id,
      startedAt: workout.startedAt,
      endedAt: workout.endedAt,
      templateName: workoutTemplate.name,
    })
    .from(workout)
    .leftJoin(workoutTemplate, eq(workoutTemplate.id, workout.templateId))
    .where(and(isNull(workout.deletedAt), isNotNull(workout.endedAt)))
    .orderBy(desc(workout.startedAt));
  if (rows.length === 0) return [];
  const sets = await db
    .select({
      workoutId: workoutExercise.workoutId,
      workoutExerciseId: workoutExercise.id,
      weightG: setEntry.weightG,
      reps: setEntry.reps,
      kind: setEntry.kind,
    })
    .from(setEntry)
    .innerJoin(workoutExercise, eq(workoutExercise.id, setEntry.workoutExerciseId))
    .where(
      inArray(
        workoutExercise.workoutId,
        rows.map((r) => r.id),
      ),
    );
  return rows.map((r) => {
    const mine = sets.filter((s) => s.workoutId === r.id);
    return {
      id: r.id,
      startedAt: r.startedAt,
      // Listed workouts are finished, so `endedAt` is set.
      endedAt: r.endedAt ?? r.startedAt,
      templateName: r.templateName,
      exerciseCount: new Set(mine.map((s) => s.workoutExerciseId)).size,
      setCount: mine.filter((s) => s.kind === "working").length,
      volume: totalVolume(mine),
    };
  });
}

/** Done working sets of workouts that are not deleted, with their exercise's region weights. */
export async function regionSets(db: DbOrTx): Promise<WeightedSet[]> {
  const rows = await db
    .select({
      at: workout.startedAt,
      builtinKey: exercise.builtinKey,
      muscleGroup: exercise.muscleGroup,
    })
    .from(setEntry)
    .innerJoin(workoutExercise, eq(workoutExercise.id, setEntry.workoutExerciseId))
    .innerJoin(workout, eq(workout.id, workoutExercise.workoutId))
    .innerJoin(exercise, eq(exercise.id, workoutExercise.exerciseId))
    .where(
      and(isNull(workout.deletedAt), isNotNull(setEntry.doneAt), eq(setEntry.kind, "working")),
    );
  return rows.map((r) => ({ at: r.at, weights: exerciseRegionWeights(r) }));
}

export interface FinishedSet {
  readonly kind: SetKind;
  readonly weightG: number;
  readonly reps: number;
  readonly rpeX10: number | null;
}

export interface FinishedExercise {
  readonly exerciseId: string;
  readonly name: string;
  readonly builtinKey: string | null;
  readonly muscleGroup: MuscleGroup;
  /** Done sets, warm-ups included, in order. */
  readonly sets: readonly FinishedSet[];
}

export interface FinishedWorkout {
  readonly id: string;
  readonly startedAt: Date;
  readonly endedAt: Date;
  readonly templateName: string | null;
  /** Exercises with at least one done set, in order. */
  readonly exercises: readonly FinishedExercise[];
}

/** Finished workouts that are not deleted, oldest first, with every done set. */
export async function listFinishedWorkouts(db: DbOrTx): Promise<FinishedWorkout[]> {
  const rows = await db
    .select({
      workoutId: workout.id,
      startedAt: workout.startedAt,
      endedAt: workout.endedAt,
      templateName: workoutTemplate.name,
      workoutExerciseId: workoutExercise.id,
      exerciseId: exercise.id,
      name: exercise.name,
      builtinKey: exercise.builtinKey,
      muscleGroup: exercise.muscleGroup,
      kind: setEntry.kind,
      weightG: setEntry.weightG,
      reps: setEntry.reps,
      rpeX10: setEntry.rpeX10,
    })
    .from(setEntry)
    .innerJoin(workoutExercise, eq(workoutExercise.id, setEntry.workoutExerciseId))
    .innerJoin(workout, eq(workout.id, workoutExercise.workoutId))
    .innerJoin(exercise, eq(exercise.id, workoutExercise.exerciseId))
    .leftJoin(workoutTemplate, eq(workoutTemplate.id, workout.templateId))
    .where(and(isNull(workout.deletedAt), isNotNull(workout.endedAt), isNotNull(setEntry.doneAt)))
    .orderBy(asc(workout.startedAt), asc(workoutExercise.position), asc(setEntry.position));
  const workouts: FinishedWorkout[] = [];
  let lastExerciseRow = "";
  for (const row of rows) {
    let current = workouts.at(-1);
    if (current?.id !== row.workoutId) {
      current = {
        id: row.workoutId,
        startedAt: row.startedAt,
        endedAt: row.endedAt ?? row.startedAt,
        templateName: row.templateName,
        exercises: [],
      };
      workouts.push(current);
    }
    const exercises = current.exercises as FinishedExercise[];
    if (lastExerciseRow !== row.workoutExerciseId) {
      exercises.push({
        exerciseId: row.exerciseId,
        name: row.name,
        builtinKey: row.builtinKey,
        muscleGroup: row.muscleGroup,
        sets: [],
      });
      lastExerciseRow = row.workoutExerciseId;
    }
    const set = { kind: row.kind, weightG: row.weightG, reps: row.reps, rpeX10: row.rpeX10 };
    (exercises.at(-1)?.sets as FinishedSet[]).push(set);
  }
  return workouts;
}
