import { assertNonNegativeInteger } from "./assert.js";

/** Units a load can be shown and entered in. Storage is always grams. */
export type MassUnit = "kg" | "lb";

export const GRAMS_PER_KILOGRAM = 1000;
/** Exact by definition (international avoirdupois pound). */
export const GRAMS_PER_POUND = 453.59237;

/** The usual smallest jump on a barbell, in the display unit. */
export const DEFAULT_LOAD_STEP: Readonly<Record<MassUnit, number>> = { kg: 2.5, lb: 5 };

function gramsPer(unit: MassUnit): number {
  return unit === "kg" ? GRAMS_PER_KILOGRAM : GRAMS_PER_POUND;
}

function assertStep(step: number): void {
  if (!Number.isFinite(step) || step <= 0) {
    throw new RangeError(`step must be a positive number, got ${String(step)}`);
  }
}

/** Converts a value typed by the user into whole grams. */
export function toGrams(value: number, unit: MassUnit): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`value must be a non-negative number, got ${String(value)}`);
  }
  return Math.round(value * gramsPer(unit));
}

/** Converts stored grams into the display unit, without rounding. */
export function fromGrams(grams: number, unit: MassUnit): number {
  assertNonNegativeInteger(grams, "grams");
  return grams / gramsPer(unit);
}

/** The value to show: stored grams in the display unit, rounded to `decimals` places. */
export function displayMass(grams: number, unit: MassUnit, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(fromGrams(grams, unit) * factor) / factor;
}

/** Rounds a load to the nearest multiple of `step`, measured in the display unit. */
export function roundToStep(grams: number, unit: MassUnit, step: number): number {
  assertStep(step);
  return toGrams(Math.round(fromGrams(grams, unit) / step) * step, unit);
}

/**
 * The next load up (`1`) or down (`-1`) on the grid of `step` in the display unit. A load that is
 * off the grid moves to the nearest grid value in that direction. Never goes below zero.
 */
export function stepLoad(grams: number, unit: MassUnit, step: number, direction: 1 | -1): number {
  assertStep(step);
  const position = fromGrams(grams, unit) / step;
  // Loads converted from pounds are rounded to whole grams, so a load on the grid can sit a
  // fraction of a gram away from it. Treat anything within one gram as on the grid.
  const tolerance = 1 / (gramsPer(unit) * step);
  const index =
    direction === 1 ? Math.floor(position + tolerance) + 1 : Math.ceil(position - tolerance) - 1;
  return toGrams(Math.max(0, index) * step, unit);
}
