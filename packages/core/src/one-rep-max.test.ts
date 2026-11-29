import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { MAX_REPS_FOR_ESTIMATE, estimateOneRepMax } from "./one-rep-max.js";

describe("estimateOneRepMax", () => {
  it("applies the Epley formula in whole grams", () => {
    expect(estimateOneRepMax(100_000, 5)).toBe(116_667);
    expect(estimateOneRepMax(60_000, 10)).toBe(80_000);
  });

  it("returns the load itself for a single", () => {
    expect(estimateOneRepMax(142_500, 1)).toBe(142_500);
  });

  it("gives no estimate for 0 reps or too many reps", () => {
    expect(estimateOneRepMax(100_000, 0)).toBeNull();
    expect(estimateOneRepMax(100_000, MAX_REPS_FOR_ESTIMATE + 1)).toBeNull();
    expect(estimateOneRepMax(100_000, MAX_REPS_FOR_ESTIMATE)).not.toBeNull();
  });

  it("rejects loads and reps that are not whole non-negative numbers", () => {
    expect(() => estimateOneRepMax(-1, 5)).toThrow(RangeError);
    expect(() => estimateOneRepMax(1_000, 2.5)).toThrow(RangeError);
  });

  it("never estimates below the load and grows with reps", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 500_000 }),
        fc.integer({ min: 1, max: MAX_REPS_FOR_ESTIMATE - 1 }),
        (weight, reps) => {
          const fewer = estimateOneRepMax(weight, reps);
          const more = estimateOneRepMax(weight, reps + 1);
          expect(fewer).toBeGreaterThanOrEqual(weight);
          expect(more).toBeGreaterThanOrEqual(fewer ?? 0);
        },
      ),
    );
  });
});
