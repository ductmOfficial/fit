import { and, asc, eq, inArray, isNull, max } from "drizzle-orm";

import { newId, type DbOrTx } from "./client";
import { InvalidInputError, cleanName } from "./exercises";
import { exercise, templateExercise, workoutTemplate, type Exercise } from "./schema";

export const DEFAULT_REST_S = 120;
export const DEFAULT_TARGET_SETS = 3;

export interface TemplateItemInput {
  readonly exerciseId: string;
  readonly targetSets: number;
  readonly repsMin: number | null;
  readonly repsMax: number | null;
  readonly restS: number;
}

export interface TemplateInput {
  readonly name: string;
  readonly notes?: string | null;
  readonly items: readonly TemplateItemInput[];
}

export interface TemplateItem extends TemplateItemInput {
  readonly id: string;
  readonly position: number;
  readonly exercise: Exercise;
}

export interface Template {
  readonly id: string;
  readonly name: string;
  readonly notes: string | null;
  readonly position: number;
  readonly updatedAt: Date;
  readonly items: readonly TemplateItem[];
}

function isWhole(value: number, min: number, maxValue: number): boolean {
  return Number.isInteger(value) && value >= min && value <= maxValue;
}

/** Checks the targets of one row; throws {@link InvalidInputError} with the field name. */
export function validateTemplateItem(item: TemplateItemInput): void {
  if (!isWhole(item.targetSets, 1, 20)) {
    throw new InvalidInputError("targetSets", "sets must be a whole number from 1 to 20");
  }
  for (const [field, value] of [
    ["repsMin", item.repsMin],
    ["repsMax", item.repsMax],
  ] as const) {
    if (value !== null && !isWhole(value, 0, 999)) {
      throw new InvalidInputError(field, "reps must be a whole number from 0 to 999");
    }
  }
  if (item.repsMin !== null && item.repsMax !== null && item.repsMin > item.repsMax) {
    throw new InvalidInputError("repsMax", "the rep range ends below its start");
  }
  if (!isWhole(item.restS, 0, 3600)) {
    throw new InvalidInputError("restS", "rest must be 0 to 3600 seconds");
  }
}

function cleanNotes(notes: string | null | undefined): string | null {
  const trimmed = notes?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

async function loadItems(db: DbOrTx, templateIds: readonly string[]) {
  if (templateIds.length === 0) return new Map<string, TemplateItem[]>();
  const rows = await db
    .select({ item: templateExercise, exercise })
    .from(templateExercise)
    .innerJoin(exercise, eq(exercise.id, templateExercise.exerciseId))
    .where(inArray(templateExercise.templateId, [...templateIds]))
    .orderBy(asc(templateExercise.position));
  const byTemplate = new Map<string, TemplateItem[]>();
  for (const { item, exercise: ex } of rows) {
    const list = byTemplate.get(item.templateId) ?? [];
    list.push({
      id: item.id,
      position: item.position,
      exerciseId: item.exerciseId,
      targetSets: item.targetSets,
      repsMin: item.repsMin,
      repsMax: item.repsMax,
      restS: item.restS,
      exercise: ex,
    });
    byTemplate.set(item.templateId, list);
  }
  return byTemplate;
}

/** Templates that are not deleted, in their saved order, each with its exercises. */
export async function listTemplates(db: DbOrTx): Promise<Template[]> {
  const rows = await db
    .select()
    .from(workoutTemplate)
    .where(and(isNull(workoutTemplate.deletedAt), isNull(workoutTemplate.archivedAt)))
    .orderBy(asc(workoutTemplate.position), asc(workoutTemplate.createdAt));
  const items = await loadItems(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    notes: r.notes,
    position: r.position,
    updatedAt: r.updatedAt,
    items: items.get(r.id) ?? [],
  }));
}

export async function getTemplate(db: DbOrTx, id: string): Promise<Template | undefined> {
  const [row] = await db
    .select()
    .from(workoutTemplate)
    .where(and(eq(workoutTemplate.id, id), isNull(workoutTemplate.deletedAt)));
  if (!row) return undefined;
  const items = await loadItems(db, [id]);
  return {
    id: row.id,
    name: row.name,
    notes: row.notes,
    position: row.position,
    updatedAt: row.updatedAt,
    items: items.get(id) ?? [],
  };
}

async function insertItems(db: DbOrTx, templateId: string, items: readonly TemplateItemInput[]) {
  if (items.length === 0) return;
  await db.insert(templateExercise).values(
    items.map((item, position) => ({
      id: newId(),
      templateId,
      position,
      exerciseId: item.exerciseId,
      targetSets: item.targetSets,
      repsMin: item.repsMin,
      repsMax: item.repsMax,
      restS: item.restS,
    })),
  );
}

/** Saves a new template after the others; returns its id. */
export async function createTemplate(db: DbOrTx, input: TemplateInput): Promise<string> {
  const name = cleanName(input.name);
  input.items.forEach(validateTemplateItem);
  const id = newId();
  await db.transaction(async (tx) => {
    const [last] = await tx.select({ value: max(workoutTemplate.position) }).from(workoutTemplate);
    await tx.insert(workoutTemplate).values({
      id,
      name,
      notes: cleanNotes(input.notes),
      position: (last?.value ?? -1) + 1,
    });
    await insertItems(tx, id, input.items);
  });
  return id;
}

/**
 * Replaces a template's name, notes and rows. Rows belong to the template and are replaced with
 * it (ADR 0003); the template's `updated_at` moves.
 */
export async function updateTemplate(db: DbOrTx, id: string, input: TemplateInput): Promise<void> {
  const name = cleanName(input.name);
  input.items.forEach(validateTemplateItem);
  await db.transaction(async (tx) => {
    await tx
      .update(workoutTemplate)
      .set({ name, notes: cleanNotes(input.notes) })
      .where(eq(workoutTemplate.id, id));
    await tx.delete(templateExercise).where(eq(templateExercise.templateId, id));
    await insertItems(tx, id, input.items);
  });
}

/** Deletes a template as a tombstone; workouts started from it keep their link. */
export async function deleteTemplate(db: DbOrTx, id: string): Promise<void> {
  await db.update(workoutTemplate).set({ deletedAt: new Date() }).where(eq(workoutTemplate.id, id));
}
