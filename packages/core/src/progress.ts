/** A report's values that goals and pace read. Masses in grams, percentages ×10. */
export interface ProgressScan {
  readonly measuredAt: Date;
  readonly weightG: number;
  readonly fatMassG: number | null;
  readonly pbfX10: number | null;
  readonly targetWeightG: number | null;
  readonly ranges: Readonly<
    Record<string, { readonly low?: number; readonly high?: number }>
  > | null;
}

export type GoalKind = "weight" | "fat" | "pbf";

export interface GoalProgress {
  readonly kind: GoalKind;
  readonly start: number;
  readonly current: number;
  readonly target: number;
  /** How far it has moved towards the target, in the goal's unit; negative when it moved away. */
  readonly done: number;
  /** The distance from the start to the target, always positive. */
  readonly total: number;
  /** `done / total`, kept between 0 and 1. */
  readonly share: number;
}

function towards(kind: GoalKind, start: number, current: number, target: number): GoalProgress {
  const direction = Math.sign(target - start);
  const total = Math.abs(target - start);
  const done = (current - start) * direction;
  return {
    kind,
    start,
    current,
    target,
    done,
    total,
    share: Math.min(1, Math.max(0, done / total)),
  };
}

/**
 * Progress from the first report to the latest: weight towards the device's target weight, fat
 * mass and body fat down to the top of the device's normal range. A goal is left out when the
 * latest report has no target, or when the first report already met it.
 */
export function goalProgress(first: ProgressScan, latest: ProgressScan): GoalProgress[] {
  const goals: GoalProgress[] = [];
  const target = latest.targetWeightG;
  if (target !== null && target !== first.weightG) {
    goals.push(towards("weight", first.weightG, latest.weightG, target));
  }
  const fatHigh = latest.ranges?.fatMassG?.high;
  if (fatHigh !== undefined && first.fatMassG !== null && latest.fatMassG !== null) {
    if (first.fatMassG > fatHigh)
      goals.push(towards("fat", first.fatMassG, latest.fatMassG, fatHigh));
  }
  const pbfHigh = latest.ranges?.pbfX10?.high;
  if (pbfHigh !== undefined && first.pbfX10 !== null && latest.pbfX10 !== null) {
    if (first.pbfX10 > pbfHigh) goals.push(towards("pbf", first.pbfX10, latest.pbfX10, pbfHigh));
  }
  return goals;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface WeeklyPace {
  readonly weightG: number;
  /** `null` when either report has no fat mass. */
  readonly fatG: number | null;
}

/** Average change per week between two reports; `null` when they are less than a week apart. */
export function weeklyPace(first: ProgressScan, latest: ProgressScan): WeeklyPace | null {
  const weeks = (latest.measuredAt.getTime() - first.measuredAt.getTime()) / WEEK_MS;
  if (weeks < 1) return null;
  return {
    weightG: (latest.weightG - first.weightG) / weeks,
    fatG:
      first.fatMassG === null || latest.fatMassG === null
        ? null
        : (latest.fatMassG - first.fatMassG) / weeks,
  };
}

/**
 * Whole weeks until `current` reaches `target` at `perWeek`, rounded up; 0 when it is already
 * there, `null` when the pace leads away from it or stands still.
 */
export function weeksToTarget(current: number, target: number, perWeek: number): number | null {
  const gap = target - current;
  if (gap === 0) return 0;
  if (perWeek === 0 || Math.sign(perWeek) !== Math.sign(gap)) return null;
  return Math.ceil(gap / perWeek);
}

/**
 * The span a range track draws: the normal range and every value, with a quarter of that span
 * added on each side so no mark sits on the edge.
 */
export function trackDomain(
  values: readonly number[],
  range: { readonly low?: number; readonly high?: number },
): { readonly min: number; readonly max: number } {
  const points = [...values, ...[range.low, range.high].filter((v) => v !== undefined)];
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.25;
  return { min: Math.max(0, lo - pad), max: hi + pad };
}
