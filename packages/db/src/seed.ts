import { BUILTIN_EXERCISES, builtinExerciseId } from "./builtin-exercises";
import type { Db } from "./client";
import { exercise } from "./schema";

/**
 * Inserts built-in exercises that are missing. Rows that exist are left alone, so a user's
 * archive survives, and a release that adds entries fills them in on the next start.
 */
export async function ensureSeed(db: Db): Promise<number> {
  const inserted = await db
    .insert(exercise)
    .values(
      BUILTIN_EXERCISES.map((e) => ({
        id: builtinExerciseId(e.key),
        builtinKey: e.key,
        name: e.name.en,
        kind: e.kind,
        equipment: e.equipment,
        muscleGroup: e.muscleGroup,
      })),
    )
    .onConflictDoNothing({ target: exercise.id })
    .returning({ id: exercise.id });
  return inserted.length;
}
