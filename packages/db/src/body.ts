import { and, asc, eq, isNull } from "drizzle-orm";

import type { DbOrTx } from "./client";
import { InvalidInputError } from "./exercises";
import { bodyMetric, type BodyMetricKind } from "./schema";

/** Body weights outside this range (in grams) are typing mistakes. */
export const BODY_WEIGHT_RANGE_G = { min: 20_000, max: 400_000 } as const;

export interface BodyWeightEntry {
  readonly measuredOn: string;
  readonly weightG: number;
}

/** `<kind>:<date>`: logging the same day on two devices updates one row (ADR 0003). */
export function bodyMetricId(kind: BodyMetricKind, measuredOn: string): string {
  return `${kind}:${measuredOn}`;
}

function assertDay(measuredOn: string): void {
  const valid =
    /^\d{4}-\d{2}-\d{2}$/.test(measuredOn) &&
    !Number.isNaN(Date.parse(`${measuredOn}T00:00:00Z`)) &&
    new Date(`${measuredOn}T00:00:00Z`).toISOString().startsWith(measuredOn);
  if (!valid) throw new InvalidInputError("measuredOn", "expected a date as YYYY-MM-DD");
}

/** Saves the weight of a day, replacing any earlier value for that day. */
export async function saveBodyWeight(
  db: DbOrTx,
  measuredOn: string,
  weightG: number,
): Promise<void> {
  assertDay(measuredOn);
  if (
    !Number.isInteger(weightG) ||
    weightG < BODY_WEIGHT_RANGE_G.min ||
    weightG > BODY_WEIGHT_RANGE_G.max
  ) {
    throw new InvalidInputError("weightG", "body weight must be 20 to 400 kg in whole grams");
  }
  await db
    .insert(bodyMetric)
    .values({ id: bodyMetricId("weight", measuredOn), measuredOn, kind: "weight", value: weightG })
    .onConflictDoUpdate({
      target: bodyMetric.id,
      set: { value: weightG, deletedAt: null, updatedAt: new Date() },
    });
}

/** Removes a day's weight as a tombstone. */
export async function deleteBodyWeight(db: DbOrTx, measuredOn: string): Promise<void> {
  await db
    .update(bodyMetric)
    .set({ deletedAt: new Date() })
    .where(eq(bodyMetric.id, bodyMetricId("weight", measuredOn)));
}

/** Body weights, oldest first. */
export async function listBodyWeights(db: DbOrTx): Promise<BodyWeightEntry[]> {
  const rows = await db
    .select({ measuredOn: bodyMetric.measuredOn, weightG: bodyMetric.value })
    .from(bodyMetric)
    .where(and(eq(bodyMetric.kind, "weight"), isNull(bodyMetric.deletedAt)))
    .orderBy(asc(bodyMetric.measuredOn));
  return rows;
}
