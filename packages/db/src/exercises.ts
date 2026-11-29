import { and, asc, isNull } from "drizzle-orm";

import type { DbOrTx } from "./client";
import { exercise, type Exercise } from "./schema";

export interface ListExercisesOptions {
  /** Include exercises the user archived. Deleted rows are never returned. */
  readonly includeArchived?: boolean;
}

/** The exercise library, sorted by stored name. */
export async function listExercises(
  db: DbOrTx,
  { includeArchived = false }: ListExercisesOptions = {},
): Promise<Exercise[]> {
  return db
    .select()
    .from(exercise)
    .where(
      includeArchived
        ? isNull(exercise.deletedAt)
        : and(isNull(exercise.deletedAt), isNull(exercise.archivedAt)),
    )
    .orderBy(asc(exercise.name));
}
