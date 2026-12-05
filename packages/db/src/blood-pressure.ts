import { desc, eq, isNull } from "drizzle-orm";

import { newId, type DbOrTx } from "./client";
import { InvalidInputError } from "./exercises";
import { bloodPressure, type BloodPressure } from "./schema";

export type ReadingInput = Omit<BloodPressure, "id" | "createdAt" | "updatedAt" | "deletedAt">;

/** The same limits as the database, checked first so the form can point at the field. */
export function validateReading(
  input: Pick<ReadingInput, "systolic" | "diastolic" | "pulse">,
): void {
  const whole = (v: number) => Number.isInteger(v);
  if (!whole(input.systolic) || input.systolic < 60 || input.systolic > 260) {
    throw new InvalidInputError("systolic", "systolic must be 60 to 260 mmHg");
  }
  if (!whole(input.diastolic) || input.diastolic < 30 || input.diastolic > 160) {
    throw new InvalidInputError("diastolic", "diastolic must be 30 to 160 mmHg");
  }
  if (input.diastolic >= input.systolic) {
    throw new InvalidInputError("diastolic", "diastolic must be below systolic");
  }
  if (input.pulse !== null && (!whole(input.pulse) || input.pulse < 25 || input.pulse > 250)) {
    throw new InvalidInputError("pulse", "pulse must be 25 to 250 a minute");
  }
}

export async function createReading(db: DbOrTx, input: ReadingInput): Promise<string> {
  validateReading(input);
  const id = newId();
  await db.insert(bloodPressure).values({ id, ...input });
  return id;
}

export async function deleteReading(db: DbOrTx, id: string): Promise<void> {
  await db.update(bloodPressure).set({ deletedAt: new Date() }).where(eq(bloodPressure.id, id));
}

/** Readings that are not deleted, newest first. */
export async function listReadings(db: DbOrTx): Promise<BloodPressure[]> {
  return db
    .select()
    .from(bloodPressure)
    .where(isNull(bloodPressure.deletedAt))
    .orderBy(desc(bloodPressure.measuredAt));
}
