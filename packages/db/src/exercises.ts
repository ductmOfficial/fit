import { and, asc, eq, isNull } from "drizzle-orm";

import { newId, type DbOrTx } from "./client";
import {
  exercise,
  templateExercise,
  workoutExercise,
  type Equipment,
  type Exercise,
  type ExerciseKind,
  type MuscleGroup,
} from "./schema";

export const EXERCISE_NAME_MAX = 80;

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

export async function getExercise(db: DbOrTx, id: string): Promise<Exercise | undefined> {
  const [row] = await db
    .select()
    .from(exercise)
    .where(and(eq(exercise.id, id), isNull(exercise.deletedAt)));
  return row;
}

export interface ExerciseInput {
  readonly name: string;
  readonly equipment: Equipment;
  readonly muscleGroup: MuscleGroup;
  readonly kind?: ExerciseKind;
}

/** Thrown for input the database would reject, before it gets there. */
export class InvalidInputError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = "InvalidInputError";
  }
}

/** Trims a name and checks its length; throws {@link InvalidInputError}. */
export function cleanName(name: string, max = EXERCISE_NAME_MAX): string {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (trimmed.length === 0) throw new InvalidInputError("name", "name is required");
  if (trimmed.length > max)
    throw new InvalidInputError("name", `name is longer than ${String(max)}`);
  return trimmed;
}

export async function createExercise(db: DbOrTx, input: ExerciseInput): Promise<Exercise> {
  const [row] = await db
    .insert(exercise)
    .values({
      id: newId(),
      name: cleanName(input.name),
      equipment: input.equipment,
      muscleGroup: input.muscleGroup,
      kind: input.kind ?? "strength",
    })
    .returning();
  if (!row) throw new Error("insert returned no row");
  return row;
}

export async function updateExercise(
  db: DbOrTx,
  id: string,
  input: Partial<ExerciseInput>,
): Promise<void> {
  await db
    .update(exercise)
    .set({
      ...(input.name !== undefined && { name: cleanName(input.name) }),
      ...(input.equipment && { equipment: input.equipment }),
      ...(input.muscleGroup && { muscleGroup: input.muscleGroup }),
      ...(input.kind && { kind: input.kind }),
    })
    .where(eq(exercise.id, id));
}

export async function setExerciseArchived(
  db: DbOrTx,
  id: string,
  archived: boolean,
): Promise<void> {
  await db
    .update(exercise)
    .set({ archivedAt: archived ? new Date() : null })
    .where(eq(exercise.id, id));
}

/** True when the exercise appears in a workout or a template (deleted ones included). */
export async function exerciseInUse(db: DbOrTx, id: string): Promise<boolean> {
  const inWorkout = await db
    .select({ id: workoutExercise.id })
    .from(workoutExercise)
    .where(eq(workoutExercise.exerciseId, id))
    .limit(1);
  if (inWorkout.length > 0) return true;
  const inTemplate = await db
    .select({ id: templateExercise.id })
    .from(templateExercise)
    .where(eq(templateExercise.exerciseId, id))
    .limit(1);
  return inTemplate.length > 0;
}

export class ExerciseInUseError extends Error {
  constructor() {
    super("an exercise with history or in a template can only be archived");
    this.name = "ExerciseInUseError";
  }
}

/**
 * Deletes a custom exercise that was never used (a tombstone, ADR 0003). Built-in exercises and
 * exercises with history can only be archived.
 */
export async function deleteExercise(db: DbOrTx, id: string): Promise<void> {
  const row = await getExercise(db, id);
  if (!row) return;
  if (row.builtinKey !== null || (await exerciseInUse(db, id))) throw new ExerciseInUseError();
  await db.update(exercise).set({ deletedAt: new Date() }).where(eq(exercise.id, id));
}
