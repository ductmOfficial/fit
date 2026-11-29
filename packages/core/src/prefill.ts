import { assertNonNegativeInteger } from "./assert.js";

export interface SetValues {
  readonly weightG: number;
  readonly reps: number;
}

export interface RepTarget {
  readonly repsMin: number | null;
  readonly repsMax: number | null;
}

/**
 * The values to prefill for `count` sets of an exercise. Set *n* repeats set *n* of the last
 * session (its last set when it had fewer), so an unchanged set takes one tap to log. With no
 * previous session, sets start at no load and the top of the rep target.
 */
export function prefillSets(
  previous: readonly SetValues[],
  count: number,
  target: RepTarget = { repsMin: null, repsMax: null },
): SetValues[] {
  assertNonNegativeInteger(count, "count");
  const fallbackReps = target.repsMax ?? target.repsMin ?? 0;
  return Array.from({ length: count }, (_, index) => {
    const source = previous[Math.min(index, previous.length - 1)];
    return source
      ? { weightG: source.weightG, reps: source.reps }
      : { weightG: 0, reps: fallbackReps };
  });
}

/** The values for a set added after `sets`: a copy of the last one, or of the last session. */
export function nextSetValues(
  sets: readonly SetValues[],
  previous: readonly SetValues[],
): SetValues {
  const last = sets.at(-1);
  if (last) return { weightG: last.weightG, reps: last.reps };
  return prefillSets(previous, 1)[0] ?? { weightG: 0, reps: 0 };
}
