import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";

import { validateReading } from "./blood-pressure";
import { bodyMetricId, saveBodyWeight } from "./body";
import { newId, type DbOrTx } from "./client";
import { InvalidInputError } from "./exercises";
import {
  bloodPressure,
  bodyMetric,
  bodyScan,
  bodyScanSegment,
  type BodyRegion,
  type BodyScan,
  type BodyScanSegment,
} from "./schema";

/** Values of a report as entered; ids and bookkeeping are added on save. */
export type ScanInput = Omit<BodyScan, "id" | "createdAt" | "updatedAt" | "deletedAt">;

export interface SegmentInput {
  readonly region: BodyRegion;
  readonly leanG: number | null;
  readonly fatG: number | null;
  readonly leanImbalanceX10: number | null;
  readonly fatVerified: boolean;
}

export interface Scan extends BodyScan {
  readonly segments: readonly BodyScanSegment[];
}

export interface StationReading {
  readonly systolic: number;
  readonly diastolic: number;
  readonly pulse: number | null;
}

export interface SaveScanOptions {
  /** Blood pressure taken by the station at the same visit, saved as a reading tied to it. */
  readonly stationReading?: StationReading;
  /**
   * The report's calendar day (`YYYY-MM-DD`, in the user's time zone). When given, the report's
   * weight becomes that day's body weight unless the day already has one.
   */
  readonly dailyWeightDay?: string;
}

const MASS_FIELDS = [
  "smmG",
  "fatMassG",
  "leanMassG",
  "proteinG",
  "mineralG",
  "targetWeightG",
] as const satisfies readonly (keyof ScanInput)[];

/** Checks what the database cannot: plausible ranges for the fields people type by hand. */
export function validateScan(input: ScanInput, segments: readonly SegmentInput[]): void {
  if (!Number.isInteger(input.weightG) || input.weightG < 20_000 || input.weightG > 400_000) {
    throw new InvalidInputError("weightG", "weight must be 20 to 400 kg in whole grams");
  }
  for (const field of MASS_FIELDS) {
    const value = input[field];
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > 400_000)) {
      throw new InvalidInputError(field, `${field} must be 0 to 400 kg in whole grams`);
    }
  }
  if (input.fatMassG !== null && input.fatMassG > input.weightG) {
    throw new InvalidInputError("fatMassG", "fat mass cannot exceed weight");
  }
  for (const field of ["pbfX10", "waterPctX10", "musclePctX10", "proteinPctX10"] as const) {
    const value = input[field];
    if (value !== null && (value < 0 || value > 1000)) {
      throw new InvalidInputError(field, `${field} must be 0 to 100 %`);
    }
  }
  const regions = new Set(segments.map((s) => s.region));
  if (regions.size !== segments.length) {
    throw new InvalidInputError("segments", "each region appears once");
  }
}

async function insertSegments(db: DbOrTx, scanId: string, segments: readonly SegmentInput[]) {
  const rows = segments.filter((s) => s.leanG !== null || s.fatG !== null);
  if (rows.length === 0) return;
  await db.insert(bodyScanSegment).values(rows.map((s) => ({ id: newId(), scanId, ...s })));
}

async function saveDailyWeight(db: DbOrTx, day: string, weightG: number) {
  const [existing] = await db
    .select({ id: bodyMetric.id })
    .from(bodyMetric)
    .where(and(eq(bodyMetric.id, bodyMetricId("weight", day)), isNull(bodyMetric.deletedAt)));
  if (!existing) await saveBodyWeight(db, day, weightG);
}

export async function createScan(
  db: DbOrTx,
  input: ScanInput,
  segments: readonly SegmentInput[],
  options: SaveScanOptions = {},
): Promise<string> {
  validateScan(input, segments);
  if (options.stationReading) validateReading(options.stationReading);
  const id = newId();
  await db.transaction(async (tx) => {
    await tx.insert(bodyScan).values({ id, ...input });
    await insertSegments(tx, id, segments);
    if (options.stationReading) {
      await tx.insert(bloodPressure).values({
        id: newId(),
        measuredAt: input.measuredAt,
        ...options.stationReading,
        location: "station",
        device: input.device,
        minutesSinceCaffeine: input.minutesSinceCaffeine,
        scanId: id,
      });
    }
    if (options.dailyWeightDay) await saveDailyWeight(tx, options.dailyWeightDay, input.weightG);
  });
  return id;
}

/** Replaces a report's values and its regions (they travel together, ADR 0003). */
export async function updateScan(
  db: DbOrTx,
  id: string,
  input: ScanInput,
  segments: readonly SegmentInput[],
): Promise<void> {
  validateScan(input, segments);
  await db.transaction(async (tx) => {
    await tx.update(bodyScan).set(input).where(eq(bodyScan.id, id));
    await tx.delete(bodyScanSegment).where(eq(bodyScanSegment.scanId, id));
    await insertSegments(tx, id, segments);
  });
}

export async function deleteScan(db: DbOrTx, id: string): Promise<void> {
  await db.update(bodyScan).set({ deletedAt: new Date() }).where(eq(bodyScan.id, id));
}

async function withSegments(db: DbOrTx, scans: BodyScan[]): Promise<Scan[]> {
  if (scans.length === 0) return [];
  const segments = await db
    .select()
    .from(bodyScanSegment)
    .where(
      inArray(
        bodyScanSegment.scanId,
        scans.map((s) => s.id),
      ),
    )
    .orderBy(asc(bodyScanSegment.region));
  return scans.map((scan) => ({
    ...scan,
    segments: segments.filter((s) => s.scanId === scan.id),
  }));
}

/** Reports that are not deleted, newest first, each with its regions. */
export async function listScans(db: DbOrTx): Promise<Scan[]> {
  const rows = await db
    .select()
    .from(bodyScan)
    .where(isNull(bodyScan.deletedAt))
    .orderBy(desc(bodyScan.measuredAt));
  return withSegments(db, rows);
}

export async function getScan(db: DbOrTx, id: string): Promise<Scan | undefined> {
  const rows = await db
    .select()
    .from(bodyScan)
    .where(and(eq(bodyScan.id, id), isNull(bodyScan.deletedAt)));
  return (await withSegments(db, rows))[0];
}

/** An empty report for a form: every optional value unknown. */
export function emptyScanInput(measuredAt: Date, weightG: number): ScanInput {
  return {
    measuredAt,
    weightG,
    device: null,
    deviceVersion: null,
    location: null,
    fasted: null,
    minutesSinceCaffeine: null,
    note: null,
    heightMm: null,
    bodyScore: null,
    bodyType: null,
    smmG: null,
    fatMassG: null,
    pbfX10: null,
    leanMassG: null,
    proteinG: null,
    proteinPctX10: null,
    mineralG: null,
    waterMl: null,
    waterPctX10: null,
    musclePctX10: null,
    smiX10: null,
    visceralLevel: null,
    whrX100: null,
    bmiX10: null,
    obesityPct: null,
    bmrKcal: null,
    maintenanceKcal: null,
    targetWeightG: null,
    adjustWeightG: null,
    adjustMuscleG: null,
    adjustFatG: null,
    ranges: null,
  };
}
