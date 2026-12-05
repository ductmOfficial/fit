/** The parts of a body composition report these calculations read. */
export interface ScanLike {
  readonly measuredAt: Date;
  readonly weightG: number;
  readonly fatMassG: number | null;
  readonly deviceVersion: string | null;
  readonly fasted: boolean | null;
  readonly minutesSinceCaffeine: number | null;
}

export interface WeightChange {
  readonly weightG: number;
  readonly fatG: number;
  /** Everything that is not fat: muscle, water, bone, organs. */
  readonly leanG: number;
  /** Share of the weight change that was fat, 0–1; `null` when the weight did not change. */
  readonly fatShare: number | null;
}

/**
 * How the weight changed between two reports, split into fat and the rest. `null` when either
 * report has no fat mass.
 */
export function weightChange(from: ScanLike, to: ScanLike): WeightChange | null {
  if (from.fatMassG === null || to.fatMassG === null) return null;
  const weightG = to.weightG - from.weightG;
  const fatG = to.fatMassG - from.fatMassG;
  return {
    weightG,
    fatG,
    leanG: weightG - fatG,
    fatShare: weightG === 0 ? null : fatG / weightG,
  };
}

export type RangeStatus = "low" | "normal" | "high";

/** Where a value sits in a device's range; `null` without a value or a range. */
export function rangeStatus(
  value: number | null,
  range: { readonly low?: number; readonly high?: number } | undefined,
): RangeStatus | null {
  if (value === null || !range || (range.low === undefined && range.high === undefined))
    return null;
  if (range.low !== undefined && value < range.low) return "low";
  if (range.high !== undefined && value > range.high) return "high";
  return "normal";
}

export type ComparabilityIssue = "device" | "fasting" | "caffeine" | "time-of-day";

/** Bioimpedance readings move with time of day, food and drink; beyond two hours apart they differ. */
const TIME_OF_DAY_TOLERANCE_MIN = 120;

function minutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/**
 * Reasons two reports may not compare directly: another device version, a different fasting
 * state or caffeine timing, or a different time of day. An unknown on either side is not a reason.
 */
export function comparabilityIssues(a: ScanLike, b: ScanLike): ComparabilityIssue[] {
  const issues: ComparabilityIssue[] = [];
  if (a.deviceVersion && b.deviceVersion && a.deviceVersion !== b.deviceVersion) {
    issues.push("device");
  }
  if (a.fasted !== null && b.fasted !== null && a.fasted !== b.fasted) issues.push("fasting");
  if (
    a.minutesSinceCaffeine !== null &&
    b.minutesSinceCaffeine !== null &&
    Math.abs(a.minutesSinceCaffeine - b.minutesSinceCaffeine) > 60
  ) {
    issues.push("caffeine");
  }
  if (
    Math.abs(minutesOfDay(a.measuredAt) - minutesOfDay(b.measuredAt)) > TIME_OF_DAY_TOLERANCE_MIN
  ) {
    issues.push("time-of-day");
  }
  return issues;
}
