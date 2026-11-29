import { totalVolume } from "@fit/core";
import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";

import type { DbOrTx } from "./client";
import { setEntry, workout, workoutExercise, workoutTemplate } from "./schema";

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
