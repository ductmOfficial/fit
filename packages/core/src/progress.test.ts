import { describe, expect, it } from "vitest";

import {
  goalProgress,
  trackDomain,
  weeklyPace,
  weeksToTarget,
  type ProgressScan,
} from "./progress.js";

/** Made-up reports four weeks apart. */
const first: ProgressScan = {
  measuredAt: new Date(2026, 8, 1),
  weightG: 82_000,
  fatMassG: 21_000,
  pbfX10: 256,
  targetWeightG: 75_000,
  ranges: { fatMassG: { low: 8000, high: 16_000 }, pbfX10: { low: 100, high: 200 } },
};
const latest: ProgressScan = {
  ...first,
  measuredAt: new Date(2026, 8, 29),
  weightG: 80_600,
  fatMassG: 20_000,
  pbfX10: 248,
};

describe("goalProgress", () => {
  it("measures weight, fat and body fat towards their targets", () => {
    expect(goalProgress(first, latest)).toEqual([
      {
        kind: "weight",
        start: 82_000,
        current: 80_600,
        target: 75_000,
        done: 1400,
        total: 7000,
        share: 0.2,
      },
      {
        kind: "fat",
        start: 21_000,
        current: 20_000,
        target: 16_000,
        done: 1000,
        total: 5000,
        share: 0.2,
      },
      { kind: "pbf", start: 256, current: 248, target: 200, done: 8, total: 56, share: 8 / 56 },
    ]);
  });

  it("keeps the share between 0 and 1 and follows a target above the start", () => {
    const away = goalProgress(first, { ...latest, weightG: 83_000, fatMassG: 14_000, pbfX10: 180 });
    expect(away.map((g) => [g.kind, g.share])).toEqual([
      ["weight", 0],
      ["fat", 1],
      ["pbf", 1],
    ]);
    const gain = goalProgress(
      { ...first, weightG: 60_000 },
      { ...latest, weightG: 61_000, targetWeightG: 65_000 },
    )[0];
    expect(gain).toMatchObject({ kind: "weight", done: 1000, total: 5000, share: 0.2 });
  });

  it("leaves out goals without a target or already met at the start", () => {
    const bare = { ...latest, targetWeightG: null, ranges: null };
    expect(goalProgress(first, bare)).toEqual([]);
    expect(
      goalProgress(
        { ...first, targetWeightG: 75_000, weightG: 75_000, fatMassG: 15_000, pbfX10: 190 },
        latest,
      ),
    ).toEqual([]);
    expect(
      goalProgress({ ...first, fatMassG: null, pbfX10: null }, { ...latest, targetWeightG: null }),
    ).toEqual([]);
  });
});

describe("weeklyPace", () => {
  it("averages the change per week", () => {
    expect(weeklyPace(first, latest)).toEqual({ weightG: -350, fatG: -250 });
    expect(weeklyPace(first, { ...latest, fatMassG: null })?.fatG).toBeNull();
  });

  it("needs a week between the reports", () => {
    expect(weeklyPace(first, { ...latest, measuredAt: new Date(2026, 8, 5) })).toBeNull();
  });
});

describe("weeksToTarget", () => {
  it("rounds up the weeks left at the current pace", () => {
    expect(weeksToTarget(20_000, 16_000, -250)).toBe(16);
    expect(weeksToTarget(20_000, 16_000, -300)).toBe(14);
    expect(weeksToTarget(16_000, 16_000, -300)).toBe(0);
  });

  it("gives no date when the pace leads away or stands still", () => {
    expect(weeksToTarget(20_000, 16_000, 100)).toBeNull();
    expect(weeksToTarget(20_000, 16_000, 0)).toBeNull();
  });
});

describe("trackDomain", () => {
  it("pads the range and the values by a quarter on each side", () => {
    expect(trackDomain([170, 180], { low: 100, high: 200 })).toEqual({ min: 75, max: 225 });
    expect(trackDomain([7], { high: 9 })).toEqual({ min: 6.5, max: 9.5 });
  });

  it("never goes below zero and copes with a single point", () => {
    expect(trackDomain([2], { low: 3 })).toEqual({ min: 1.75, max: 3.25 });
    expect(trackDomain([5], {})).toEqual({ min: 3.75, max: 6.25 });
    expect(trackDomain([1], { low: 10, high: 20 }).min).toBe(0);
  });
});
