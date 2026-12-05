export interface Reading {
  readonly measuredAt: Date;
  readonly systolic: number;
  readonly diastolic: number;
  readonly pulse: number | null;
}

export interface ReadingAverage {
  readonly systolic: number;
  readonly diastolic: number;
  /** `null` when no reading in the window has a pulse. */
  readonly pulse: number | null;
  readonly count: number;
}

/** The reference line for readings taken at home, shown as a reference only (mmHg). */
export const HOME_REFERENCE = { systolic: 135, diastolic: 85 } as const;

/**
 * Rounded average of the readings taken in the `days` before `now` (inclusive), or `null` when
 * there are none.
 */
export function averageReadings(
  readings: readonly Reading[],
  now: Date,
  days = 7,
): ReadingAverage | null {
  const since = now.getTime() - days * 24 * 60 * 60 * 1000;
  const window = readings.filter((r) => {
    const at = r.measuredAt.getTime();
    return at >= since && at <= now.getTime();
  });
  if (window.length === 0) return null;
  const mean = (values: readonly number[]) =>
    Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
  const pulses = window.flatMap((r) => (r.pulse === null ? [] : [r.pulse]));
  return {
    systolic: mean(window.map((r) => r.systolic)),
    diastolic: mean(window.map((r) => r.diastolic)),
    pulse: pulses.length === 0 ? null : mean(pulses),
    count: window.length,
  };
}
