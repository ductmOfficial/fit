import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { bodyMetricId } from "./body";
import type { DbOrTx } from "./client";
import { InvalidInputError } from "./exercises";
import { bodyMetric, type BodyMetricKind } from "./schema";

/** The tape measurements of a day, in millimetres. */
export const TAPE_KINDS = [
  "chest",
  "waist",
  "hip",
  "shoulder_circumference",
  "shoulder_width",
] as const satisfies readonly BodyMetricKind[];
export type TapeKind = (typeof TAPE_KINDS)[number];

export interface TapeDay {
  readonly measuredOn: string;
  readonly values: Partial<Record<TapeKind, number>>;
  readonly note: string | null;
}

/** A tape reading outside 10–300 cm is a typing mistake. */
const RANGE_MM = { min: 100, max: 3000 } as const;

/**
 * Saves the measurements of a day: each given kind replaces that day's value, and a kind left
 * out is cleared. The note is kept on every row of the day.
 */
export async function saveTapeDay(
  db: DbOrTx,
  measuredOn: string,
  values: Partial<Record<TapeKind, number | null>>,
  note: string | null,
): Promise<void> {
  for (const kind of TAPE_KINDS) {
    const value = values[kind];
    if (
      value != null &&
      (!Number.isInteger(value) || value < RANGE_MM.min || value > RANGE_MM.max)
    ) {
      throw new InvalidInputError(kind, `${kind} must be 10 to 300 cm in whole millimetres`);
    }
  }
  const cleanNote = note?.trim() ? note.trim() : null;
  await db.transaction(async (tx) => {
    for (const kind of TAPE_KINDS) {
      const value = values[kind];
      const id = bodyMetricId(kind, measuredOn);
      if (value == null) {
        await tx
          .update(bodyMetric)
          .set({ deletedAt: new Date() })
          .where(and(eq(bodyMetric.id, id), isNull(bodyMetric.deletedAt)));
        continue;
      }
      await tx
        .insert(bodyMetric)
        .values({ id, measuredOn, kind, value, note: cleanNote })
        .onConflictDoUpdate({
          target: bodyMetric.id,
          set: { value, note: cleanNote, deletedAt: null, updatedAt: new Date() },
        });
    }
  });
}

/** Removes every tape measurement of a day, as tombstones. */
export async function deleteTapeDay(db: DbOrTx, measuredOn: string): Promise<void> {
  await saveTapeDay(db, measuredOn, {}, null);
}

/** Days with at least one tape measurement, oldest first. */
export async function listTapeDays(db: DbOrTx): Promise<TapeDay[]> {
  const rows = await db
    .select()
    .from(bodyMetric)
    .where(and(inArray(bodyMetric.kind, [...TAPE_KINDS]), isNull(bodyMetric.deletedAt)))
    .orderBy(asc(bodyMetric.measuredOn));
  const days: TapeDay[] = [];
  for (const row of rows) {
    const last = days.at(-1);
    const kind = row.kind as TapeKind;
    if (last?.measuredOn === row.measuredOn) {
      (last.values as Record<TapeKind, number>)[kind] = row.value;
    } else {
      days.push({ measuredOn: row.measuredOn, values: { [kind]: row.value }, note: row.note });
    }
  }
  return days;
}
