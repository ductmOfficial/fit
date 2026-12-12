import { assertNonNegativeInteger } from "./assert.js";
import { prefillSets, type RepTarget, type SetValues } from "./prefill.js";
import { stepLoad, type MassUnit } from "./units.js";

/** A template's goal for one exercise: how many working sets, and the rep range. */
export interface ProgressionTarget extends RepTarget {
  readonly sets: number;
}

/** A load increase, explained by the reps reached last time. */
export interface Progression {
  /** The heaviest working set last time, and the same set one step up. */
  readonly fromG: number;
  readonly toG: number;
  /** The top of the rep range, which every set reached. */
  readonly reps: number;
  /** The reps to aim for at the new load: the bottom of the range. */
  readonly nextReps: number;
}

/**
 * Double progression, a simple rule rather than coaching: when last session had at least the
 * target number of working sets and every one reached the top of the rep range, add one load step
 * and go back to the bottom of the range. Anything else keeps last session's numbers. There is no
 * suggestion without a rep target, or for sets with no load (body weight).
 */
export function suggestProgression(
  previous: readonly SetValues[],
  target: ProgressionTarget,
  unit: MassUnit,
  step: number,
): Progression | null {
  assertNonNegativeInteger(target.sets, "sets");
  const top = target.repsMax ?? target.repsMin;
  if (top === null || top === 0) return null;
  if (previous.length === 0 || previous.length < target.sets) return null;
  if (previous.some((set) => set.weightG === 0 || set.reps < top)) return null;
  const fromG = Math.max(...previous.map((set) => set.weightG));
  return {
    fromG,
    toG: stepLoad(fromG, unit, step, 1),
    reps: top,
    nextReps: target.repsMin ?? top,
  };
}

/**
 * The sets to prefill when a template starts: last session's numbers, each one load step up at
 * the bottom of the rep range when `suggestProgression` says so.
 */
export function progressedSets(
  previous: readonly SetValues[],
  target: ProgressionTarget,
  unit: MassUnit,
  step: number,
): SetValues[] {
  const sets = prefillSets(previous, target.sets, target);
  const progression = suggestProgression(previous, target, unit, step);
  if (!progression) return sets;
  return sets.map((set) => ({
    weightG: stepLoad(set.weightG, unit, step, 1),
    reps: progression.nextReps,
  }));
}
