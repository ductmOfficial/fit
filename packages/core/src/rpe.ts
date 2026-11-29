import { assertNonNegativeInteger } from "./assert.js";

export const RPE_MIN = 1;
export const RPE_MAX = 10;

/** Stores an RPE (1–10 in half steps) as an integer number of tenths: 8.5 → 85. */
export function rpeToTenths(rpe: number): number {
  if (!Number.isInteger(rpe * 2) || rpe < RPE_MIN || rpe > RPE_MAX) {
    throw new RangeError(`RPE must be 1–10 in steps of 0.5, got ${String(rpe)}`);
  }
  return rpe * 10;
}

/** Reads an RPE stored by {@link rpeToTenths}. */
export function rpeFromTenths(tenths: number): number {
  assertNonNegativeInteger(tenths, "tenths");
  if (tenths % 5 !== 0 || tenths < RPE_MIN * 10 || tenths > RPE_MAX * 10) {
    throw new RangeError(`stored RPE must be 10–100 in steps of 5, got ${String(tenths)}`);
  }
  return tenths / 10;
}
