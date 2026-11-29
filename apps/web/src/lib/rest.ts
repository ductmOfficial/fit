import type { WorkoutDetail } from "@fit/db";

/** Adjustments to the current rest, kept on this device so they survive a reload. */
export interface RestAdjustment {
  /** The set whose rest this adjusts; a newer done set starts a fresh rest. */
  readonly setId: string;
  readonly extraS: number;
  readonly dismissed: boolean;
}

export const REST_KEY = "fit:rest";
/** After this long past zero the timer stops showing overtime. */
export const OVERTIME_LIMIT_S = 5 * 60;

export interface RestTimer {
  readonly setId: string;
  readonly endsAtMs: number;
  readonly totalS: number;
}

/**
 * The rest that follows the most recently completed set of the workout, if that exercise has
 * rest. It is derived from the set's `done_at`, so it is right after a reload or a locked screen.
 */
export function currentRest(
  detail: WorkoutDetail,
  adjustment: RestAdjustment | null,
): RestTimer | null {
  let latest: { setId: string; doneAtMs: number; restS: number } | null = null;
  for (const item of detail.exercises) {
    for (const set of item.sets) {
      const doneAtMs = set.doneAt?.getTime();
      if (doneAtMs !== undefined && (latest === null || doneAtMs > latest.doneAtMs)) {
        latest = { setId: set.id, doneAtMs, restS: item.restS };
      }
    }
  }
  if (latest === null || latest.restS <= 0) return null;
  const mine = adjustment?.setId === latest.setId ? adjustment : null;
  if (mine?.dismissed) return null;
  const totalS = Math.max(0, latest.restS + (mine?.extraS ?? 0));
  return { setId: latest.setId, endsAtMs: latest.doneAtMs + totalS * 1000, totalS };
}

/** Whole seconds left, rounded up; negative once the rest is over. */
export function secondsLeft(timer: RestTimer, nowMs: number): number {
  return Math.ceil((timer.endsAtMs - nowMs) / 1000);
}

export function readAdjustment(): RestAdjustment | null {
  try {
    const value = JSON.parse(localStorage.getItem(REST_KEY) ?? "null") as unknown;
    if (typeof value !== "object" || value === null) return null;
    const { setId, extraS, dismissed } = value as Record<string, unknown>;
    return typeof setId === "string" && typeof extraS === "number" && typeof dismissed === "boolean"
      ? { setId, extraS, dismissed }
      : null;
  } catch {
    return null;
  }
}

export function writeAdjustment(adjustment: RestAdjustment): void {
  try {
    localStorage.setItem(REST_KEY, JSON.stringify(adjustment));
  } catch {
    // Without storage the adjustment lasts until the page reloads.
  }
}
