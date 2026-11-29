import { sql } from "drizzle-orm";

import { BUILTIN_EXERCISES, builtinExerciseId } from "./builtin-exercises";
import type { Db } from "./client";
import { exercise } from "./schema";

/**
 * Inserts built-in exercises that are missing. Rows that exist are left alone, so a user's
 * archive survives, and a release that adds entries fills them in on the next start.
 */
export async function ensureSeed(db: Db): Promise<number> {
  // Built-in rows are the same on every device, so seeding is not a change to sync (ADR 0004).
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('fit.applying', 'on', true)`);
    const inserted = await tx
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
  });
}
