import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { comparabilityIssues, rangeStatus, weightChange, type ScanLike } from "./body.js";

const scan = (patch: Partial<ScanLike>): ScanLike => ({
  measuredAt: new Date(2026, 8, 14, 9, 0),
  weightG: 80_400,
  fatMassG: 21_000,
  deviceVersion: "v2",
  fasted: false,
  minutesSinceCaffeine: 60,
  ...patch,
});

describe("weightChange", () => {
  it("splits a loss into fat and lean", () => {
    const change = weightChange(scan({}), scan({ weightG: 78_300, fatMassG: 19_600 }));
    expect(change).toMatchObject({ weightG: -2100, fatG: -1400, leanG: -700 });
    expect(change?.fatShare).toBeCloseTo(2 / 3, 5);
  });

  it("handles fat lost while lean was gained, and no change at all", () => {
    expect(
      weightChange(
        scan({ weightG: 79_000, fatMassG: 20_600 }),
        scan({ weightG: 78_300, fatMassG: 19_600 }),
      ),
    ).toMatchObject({
      fatG: -1000,
      leanG: 300,
    });
    expect(weightChange(scan({}), scan({ fatMassG: 20_600 }))?.fatShare).toBeNull();
  });

  it("needs fat mass on both reports", () => {
    expect(weightChange(scan({ fatMassG: null }), scan({}))).toBeNull();
    expect(weightChange(scan({}), scan({ fatMassG: null }))).toBeNull();
  });

  it("always adds up", () => {
    const grams = fc.integer({ min: 30_000, max: 200_000 });
    fc.assert(
      fc.property(grams, grams, grams, grams, (w1, w2, f1, f2) => {
        const c = weightChange(
          scan({ weightG: w1, fatMassG: f1 }),
          scan({ weightG: w2, fatMassG: f2 }),
        );
        expect((c?.fatG ?? 0) + (c?.leanG ?? 0)).toBe(c?.weightG);
      }),
    );
  });
});

describe("rangeStatus", () => {
  it("places a value in the device's range", () => {
    const range = { low: 8000, high: 16_000 };
    expect(rangeStatus(17_000, range)).toBe("high");
    expect(rangeStatus(16_000, range)).toBe("normal");
    expect(rangeStatus(7000, range)).toBe("low");
    expect(rangeStatus(9, { high: 9 })).toBe("normal");
    expect(rangeStatus(3400, { low: 3450 })).toBe("low");
  });

  it("says nothing without a value or a range", () => {
    expect(rangeStatus(null, { low: 1 })).toBeNull();
    expect(rangeStatus(5, undefined)).toBeNull();
    expect(rangeStatus(5, {})).toBeNull();
  });
});

describe("comparabilityIssues", () => {
  it("finds no issue between reports taken the same way", () => {
    expect(
      comparabilityIssues(scan({}), scan({ measuredAt: new Date(2026, 10, 9, 8, 30) })),
    ).toEqual([]);
  });

  it("names every difference that matters", () => {
    const other = scan({
      measuredAt: new Date(2026, 10, 20, 18, 0),
      deviceVersion: "v3",
      fasted: true,
      minutesSinceCaffeine: 300,
    });
    expect(comparabilityIssues(scan({}), other)).toEqual([
      "device",
      "fasting",
      "caffeine",
      "time-of-day",
    ]);
  });

  it("does not count unknowns as differences", () => {
    const unknown = scan({ deviceVersion: null, fasted: null, minutesSinceCaffeine: null });
    expect(comparabilityIssues(scan({}), unknown)).toEqual([]);
  });
});
