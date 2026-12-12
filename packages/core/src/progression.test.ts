import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { progressedSets, suggestProgression } from "./progression.js";

const range = { sets: 3, repsMin: 8, repsMax: 12 };
const sets = (weightG: number, ...reps: number[]) => reps.map((r) => ({ weightG, reps: r }));

describe("suggestProgression", () => {
  it("adds one step when every set reached the top of the range", () => {
    expect(suggestProgression(sets(60_000, 12, 12, 13), range, "kg", 2.5)).toEqual({
      fromG: 60_000,
      toG: 62_500,
      reps: 12,
      nextReps: 8,
    });
  });

  it("holds when a set fell short or there were fewer sets than planned", () => {
    expect(suggestProgression(sets(60_000, 12, 12, 11), range, "kg", 2.5)).toBeNull();
    expect(suggestProgression(sets(60_000, 12, 12), range, "kg", 2.5)).toBeNull();
    expect(suggestProgression([], range, "kg", 2.5)).toBeNull();
  });

  it("needs a rep target and a load", () => {
    expect(
      suggestProgression(
        sets(60_000, 12, 12, 12),
        { sets: 3, repsMin: null, repsMax: null },
        "kg",
        2.5,
      ),
    ).toBeNull();
    expect(
      suggestProgression(sets(60_000, 12, 12, 12), { sets: 3, repsMin: 0, repsMax: 0 }, "kg", 2.5),
    ).toBeNull();
    expect(suggestProgression(sets(0, 12, 12, 12), range, "kg", 2.5)).toBeNull();
  });

  it("treats a single target as both ends of the range", () => {
    expect(
      suggestProgression(sets(100_000, 5, 5, 5), { sets: 3, repsMin: 5, repsMax: null }, "kg", 2.5),
    ).toMatchObject({ toG: 102_500, reps: 5, nextReps: 5 });
    expect(
      suggestProgression(sets(100_000, 5, 5, 5), { sets: 3, repsMin: null, repsMax: 5 }, "kg", 5),
    ).toMatchObject({ toG: 105_000, reps: 5, nextReps: 5 });
  });

  it("steps on the grid of the display unit, from the heaviest set", () => {
    const pyramid = [
      { weightG: 90_718, reps: 12 },
      { weightG: 102_058, reps: 12 },
    ];
    expect(
      suggestProgression(pyramid, { sets: 2, repsMin: 8, repsMax: 12 }, "lb", 5),
    ).toMatchObject({
      fromG: 102_058,
      toG: 104_326,
    });
  });
});

describe("progressedSets", () => {
  it("prefills each set one step up at the bottom of the range", () => {
    expect(progressedSets(sets(60_000, 12, 12, 12), range, "kg", 2.5)).toEqual(
      sets(62_500, 8, 8, 8),
    );
  });

  it("repeats last session when there is no increase", () => {
    expect(progressedSets(sets(60_000, 12, 11, 10), range, "kg", 2.5)).toEqual(
      sets(60_000, 12, 11, 10),
    );
    expect(progressedSets([], range, "kg", 2.5)).toEqual(sets(0, 12, 12, 12));
  });

  it("never lowers a load and always returns the planned number of sets", () => {
    const values = fc.record({ weightG: fc.nat(300_000), reps: fc.nat(20) });
    fc.assert(
      fc.property(
        fc.array(values, { minLength: 1, maxLength: 6 }),
        fc.integer({ min: 1, max: 6 }),
        fc.constantFrom<"kg" | "lb">("kg", "lb"),
        (previous, count, unit) => {
          const target = { sets: count, repsMin: 5, repsMax: 10 };
          const result = progressedSets(previous, target, unit, unit === "kg" ? 2.5 : 5);
          expect(result).toHaveLength(count);
          result.forEach((set, index) => {
            const source = previous[Math.min(index, previous.length - 1)];
            expect(set.weightG).toBeGreaterThanOrEqual(source?.weightG ?? 0);
          });
        },
      ),
    );
  });
});
