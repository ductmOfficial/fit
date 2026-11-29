import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { rpeFromTenths, rpeToTenths } from "./rpe.js";

describe("RPE storage", () => {
  it("stores half steps as tenths", () => {
    expect(rpeToTenths(8.5)).toBe(85);
    expect(rpeToTenths(10)).toBe(100);
    expect(rpeFromTenths(75)).toBe(7.5);
  });

  it("rejects values outside 1–10 or between half steps", () => {
    for (const bad of [0.5, 10.5, 8.2, Number.NaN]) {
      expect(() => rpeToTenths(bad)).toThrow(RangeError);
    }
    for (const bad of [5, 105, 82, -10]) {
      expect(() => rpeFromTenths(bad)).toThrow(RangeError);
    }
  });

  it("round-trips every allowed value", () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 20 }), (halves) => {
        const rpe = halves / 2;
        expect(rpeFromTenths(rpeToTenths(rpe))).toBe(rpe);
      }),
    );
  });
});
