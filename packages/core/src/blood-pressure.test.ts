import { describe, expect, it } from "vitest";

import { averageReadings, type Reading } from "./blood-pressure.js";

const day = (d: number, s: number, di: number, pulse: number | null = 70): Reading => ({
  measuredAt: new Date(2026, 10, d, 7),
  systolic: s,
  diastolic: di,
  pulse,
});

describe("averageReadings", () => {
  const now = new Date(2026, 10, 30, 12);

  it("averages the readings of the last seven days", () => {
    const readings = [
      day(20, 160, 100),
      day(24, 118, 72, 60),
      day(26, 121, 69, null),
      day(29, 115, 70, 80),
    ];
    expect(averageReadings(readings, now)).toEqual({
      systolic: 118,
      diastolic: 70,
      pulse: 70,
      count: 3,
    });
  });

  it("supports another window and ignores readings after now", () => {
    expect(
      averageReadings([day(20, 120, 80), day(30, 130, 90)], new Date(2026, 10, 25), 10),
    ).toEqual({
      systolic: 120,
      diastolic: 80,
      pulse: 70,
      count: 1,
    });
  });

  it("has no average without readings or pulses", () => {
    expect(averageReadings([], now)).toBeNull();
    expect(averageReadings([day(29, 120, 80, null)], now)?.pulse).toBeNull();
  });
});
