import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { leanChanges, regionWeights, weeklyRegionSets } from "./regions.js";

describe("regionWeights", () => {
  it("places muscle groups in regions, shoulders in the trunk", () => {
    expect(regionWeights("shoulders")).toEqual({ trunk: 1 });
    expect(regionWeights("triceps")).toEqual({ arms: 1 });
    expect(regionWeights("glutes")).toEqual({ legs: 1 });
    expect(regionWeights("full_body")).toEqual({ trunk: 0.5, legs: 0.5 });
    expect(regionWeights("cardio")).toEqual({});
  });

  it("adds secondary regions without lowering the primary one", () => {
    expect(regionWeights("chest", { arms: 0.5 })).toEqual({ trunk: 1, arms: 0.5 });
    expect(regionWeights("chest", { trunk: 0.5 })).toEqual({ trunk: 1 });
  });
});

describe("weeklyRegionSets", () => {
  const day = (d: number) => new Date(2026, 10, d, 18);
  const bench = { trunk: 1, arms: 0.5 };
  const squat = { legs: 1 };

  it("averages weighted sets per week over the window", () => {
    const sets = [
      ...Array.from({ length: 6 }, () => ({ at: day(3), weights: bench })),
      ...Array.from({ length: 4 }, () => ({ at: day(10), weights: squat })),
      { at: day(20), weights: squat },
    ];
    expect(weeklyRegionSets(sets, day(1), day(15))).toEqual({ trunk: 3, arms: 1.5, legs: 2 });
  });

  it("counts a short window as one week and says when nothing was logged", () => {
    expect(weeklyRegionSets([{ at: day(3), weights: squat }], day(1), day(4))).toEqual({
      trunk: 0,
      arms: 0,
      legs: 1,
    });
    expect(weeklyRegionSets([], day(1), day(15))).toBeNull();
  });

  it("never counts more sets than were logged", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 28 }), { maxLength: 40 }), (days) => {
        const result = weeklyRegionSets(
          days.map((d) => ({ at: day(d), weights: squat })),
          day(1),
          day(29),
        );
        if (result) expect(result.legs * 4).toBeLessThanOrEqual(days.length + 0.2);
      }),
    );
  });
});

describe("leanChanges", () => {
  it("sums both sides and flags changes within about 2 % as noise", () => {
    const first = {
      trunk: 26_400,
      left_arm: 3300,
      right_arm: 3240,
      left_leg: 9100,
      right_leg: 9180,
    };
    const later = {
      trunk: 25_770,
      left_arm: 3210,
      right_arm: 3150,
      left_leg: 9240,
      right_leg: 9320,
    };
    expect(leanChanges(first, later)).toEqual([
      { region: "trunk", fromG: 26_400, toG: 25_770, changeG: -630, noise: false },
      { region: "arms", fromG: 6540, toG: 6360, changeG: -180, noise: false },
      { region: "legs", fromG: 18_280, toG: 18_560, changeG: 280, noise: true },
    ]);
  });

  it("leaves out regions missing on either report", () => {
    expect(
      leanChanges(
        { trunk: 25_000, left_arm: 3000 },
        { trunk: 25_100, left_arm: 3000, right_arm: 3000 },
      ),
    ).toEqual([{ region: "trunk", fromG: 25_000, toG: 25_100, changeG: 100, noise: true }]);
  });
});
