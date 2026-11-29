import { assertNonNegativeInteger } from "./assert.js";

/** Above this many reps the estimate drifts too far from a tested single to be useful. */
export const MAX_REPS_FOR_ESTIMATE = 12;

/**
 * Estimated one-rep max in grams, by the Epley formula: weight × (1 + reps / 30).
 * Returns `null` for 0 reps or more than {@link MAX_REPS_FOR_ESTIMATE}; a single returns its load.
 */
export function estimateOneRepMax(weightG: number, reps: number): number | null {
  assertNonNegativeInteger(weightG, "weightG");
  assertNonNegativeInteger(reps, "reps");
  if (reps === 0 || reps > MAX_REPS_FOR_ESTIMATE) return null;
  if (reps === 1) return weightG;
  return Math.round((weightG * (30 + reps)) / 30);
}
