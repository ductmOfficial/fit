import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { nextSetValues, prefillSets } from "./prefill.js";

const last = [
  { weightG: 100_000, reps: 5 },
  { weightG: 100_000, reps: 5 },
  { weightG: 100_000, reps: 4 },
];

describe("prefillSets", () => {
  it("repeats the last session set by set", () => {
    expect(prefillSets(last, 3)).toEqual(last);
  });

  it("repeats the last set when more sets are planned", () => {
    expect(prefillSets(last, 4).at(-1)).toEqual({ weightG: 100_000, reps: 4 });
  });

  it("starts empty at the top of the rep target without history", () => {
    expect(prefillSets([], 2, { repsMin: 8, repsMax: 12 })).toEqual([
      { weightG: 0, reps: 12 },
      { weightG: 0, reps: 12 },
    ]);
    expect(prefillSets([], 1, { repsMin: 5, repsMax: null })).toEqual([{ weightG: 0, reps: 5 }]);
    expect(prefillSets([], 1)).toEqual([{ weightG: 0, reps: 0 }]);
    expect(prefillSets(last, 0)).toEqual([]);
  });

  it("rejects a count that is not a whole number", () => {
    expect(() => prefillSets(last, -1)).toThrow(RangeError);
  });

  it("always returns the planned number of sets, each from the last session", () => {
    const values = fc.record({ weightG: fc.nat(300_000), reps: fc.nat(30) });
    fc.assert(
      fc.property(fc.array(values, { minLength: 1, maxLength: 8 }), fc.nat(10), (prev, count) => {
        const sets = prefillSets(prev, count);
        expect(sets).toHaveLength(count);
        for (const set of sets) expect(prev).toContainEqual(set);
      }),
    );
  });
});

describe("nextSetValues", () => {
  it("copies the last set of this session", () => {
    expect(nextSetValues([{ weightG: 60_000, reps: 8 }], last)).toEqual({
      weightG: 60_000,
      reps: 8,
    });
  });

  it("falls back to the last session, then to nothing", () => {
    expect(nextSetValues([], last)).toEqual({ weightG: 100_000, reps: 5 });
    expect(nextSetValues([], [])).toEqual({ weightG: 0, reps: 0 });
  });
});
