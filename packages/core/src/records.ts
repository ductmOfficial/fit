import { estimateOneRepMax } from "./one-rep-max.js";
import { setVolume, totalVolume, type SetLoad } from "./volume.js";

/** The best numbers for one exercise. `null` where nothing qualifies yet. */
export interface Records {
  /** Heaviest load lifted for at least one rep, in grams. */
  readonly heaviestG: number | null;
  /** Best estimated one-rep max, in grams. */
  readonly bestOneRepMaxG: number | null;
  /** Most volume in one session, in gram-reps. */
  readonly bestSessionVolume: number | null;
}

export const NO_RECORDS: Records = {
  heaviestG: null,
  bestOneRepMaxG: null,
  bestSessionVolume: null,
};

function maxOrNull(values: readonly (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length === 0 ? null : Math.max(...present);
}

/** Working sets with at least one rep and some load count towards records. */
function counts(set: SetLoad): boolean {
  return set.kind === "working" && set.reps > 0 && set.weightG > 0;
}

/** Records from sessions of one exercise, each a list of its done sets. */
export function recordsOf(sessions: readonly (readonly SetLoad[])[]): Records {
  const sets = sessions.flat().filter(counts);
  const volumes = sessions.map((s) => totalVolume(s.filter(counts)));
  return {
    heaviestG: maxOrNull(sets.map((s) => s.weightG)),
    bestOneRepMaxG: maxOrNull(sets.map((s) => estimateOneRepMax(s.weightG, s.reps))),
    bestSessionVolume: maxOrNull(volumes.map((v) => (v > 0 ? v : null))),
  };
}

export type RecordKind = "heaviest" | "oneRepMax";

/**
 * Which records a set beats compared with `before` (records from earlier sessions). A first set
 * ever with load beats both. Warm-ups and sets without load or reps never do.
 */
export function recordsBeaten(set: SetLoad, before: Records): RecordKind[] {
  if (!counts(set)) return [];
  const beaten: RecordKind[] = [];
  if (before.heaviestG === null || set.weightG > before.heaviestG) beaten.push("heaviest");
  const oneRepMax = estimateOneRepMax(set.weightG, set.reps);
  if (oneRepMax !== null && (before.bestOneRepMaxG === null || oneRepMax > before.bestOneRepMaxG)) {
    beaten.push("oneRepMax");
  }
  return beaten;
}

/** Per-session numbers for charts: best estimated 1RM and total volume. */
export function sessionStats(sets: readonly SetLoad[]): {
  oneRepMaxG: number | null;
  volume: number;
  heaviestG: number | null;
} {
  const qualifying = sets.filter(counts);
  return {
    oneRepMaxG: maxOrNull(qualifying.map((s) => estimateOneRepMax(s.weightG, s.reps))),
    volume: qualifying.reduce((sum, s) => sum + setVolume(s), 0),
    heaviestG: maxOrNull(qualifying.map((s) => s.weightG)),
  };
}
