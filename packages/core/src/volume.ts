import { assertNonNegativeInteger } from "./assert.js";

export type SetKind = "warmup" | "working";

export interface SetLoad {
  readonly weightG: number;
  readonly reps: number;
  readonly kind: SetKind;
}

/** Load × reps for one set, in gram-reps. A bodyweight set with no added load counts 0. */
export function setVolume(set: Pick<SetLoad, "weightG" | "reps">): number {
  assertNonNegativeInteger(set.weightG, "weightG");
  assertNonNegativeInteger(set.reps, "reps");
  return set.weightG * set.reps;
}

/** Sum of {@link setVolume} over working sets; warm-ups are left out. */
export function totalVolume(sets: readonly SetLoad[]): number {
  return sets.reduce((sum, set) => (set.kind === "working" ? sum + setVolume(set) : sum), 0);
}
