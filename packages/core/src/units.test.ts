import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  GRAMS_PER_KILOGRAM,
  GRAMS_PER_POUND,
  displayMass,
  fromGrams,
  roundToStep,
  stepLoad,
  toGrams,
  type MassUnit,
} from "./units.js";

const unit = fc.constantFrom<MassUnit>("kg", "lb");
/** Loads a person types: up to 1000 in the display unit, one decimal place. */
const typedLoad = fc.integer({ min: 0, max: 10_000 }).map((tenths) => tenths / 10);

describe("toGrams / fromGrams", () => {
  it("converts kilograms and pounds to whole grams", () => {
    expect(toGrams(102.5, "kg")).toBe(102_500);
    expect(toGrams(225, "lb")).toBe(102_058);
    expect(toGrams(0, "lb")).toBe(0);
    expect(fromGrams(102_500, "kg")).toBe(102.5);
  });

  it("rejects negative or non-finite input", () => {
    expect(() => toGrams(-1, "kg")).toThrow(RangeError);
    expect(() => toGrams(Number.NaN, "kg")).toThrow(RangeError);
    expect(() => toGrams(Number.POSITIVE_INFINITY, "lb")).toThrow(RangeError);
    expect(() => fromGrams(1.5, "kg")).toThrow(RangeError);
    expect(() => fromGrams(-1, "kg")).toThrow(RangeError);
  });

  it("shows a typed value unchanged after a round trip through storage", () => {
    fc.assert(
      fc.property(typedLoad, unit, (value, u) => {
        expect(displayMass(toGrams(value, u), u)).toBe(value);
      }),
    );
  });

  it("drifts by at most half a display step plus half a gram when shown and stored again", () => {
    // Showing rounds to 0.1 (at most 0.05 off); storing what was shown rounds to a whole gram
    // (at most 0.5 g off, about 0.0011 lb). Every gram value up to 500 kg stays within this.
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 500_000 }), unit, (grams, u) => {
        const halfGram = 0.5 / (u === "kg" ? GRAMS_PER_KILOGRAM : GRAMS_PER_POUND);
        const shown = displayMass(grams, u);
        const drift = Math.abs(fromGrams(toGrams(shown, u), u) - fromGrams(grams, u));
        expect(drift).toBeLessThanOrEqual(0.05 + halfGram + 1e-9);
      }),
    );
  });

  it("keeps the worst pound case within the bound", () => {
    // The largest drift up to 500 kg (found by scanning every gram): 464 592 g shows as
    // 1024.3 lb, which is stored as 464 615 g, 0.0507 lb away.
    expect(displayMass(464_592, "lb")).toBe(1024.3);
    expect(toGrams(1024.3, "lb")).toBe(464_615);
    const drift = fromGrams(464_615, "lb") - fromGrams(464_592, "lb");
    expect(drift).toBeGreaterThan(0.05);
    expect(drift).toBeLessThanOrEqual(0.05 + 0.5 / GRAMS_PER_POUND);
  });
});

describe("displayMass", () => {
  it("rounds to the requested number of decimals", () => {
    expect(displayMass(102_058, "lb")).toBe(225);
    expect(displayMass(1_234, "kg", 2)).toBe(1.23);
    expect(displayMass(1_250, "kg", 0)).toBe(1);
  });
});

describe("roundToStep", () => {
  it("rounds to the nearest plate jump in the display unit", () => {
    expect(roundToStep(101_000, "kg", 2.5)).toBe(100_000);
    expect(roundToStep(101_300, "kg", 2.5)).toBe(102_500);
    expect(roundToStep(toGrams(223, "lb"), "lb", 5)).toBe(toGrams(225, "lb"));
  });

  it("rejects a step that is not positive", () => {
    expect(() => roundToStep(1_000, "kg", 0)).toThrow(RangeError);
    expect(() => roundToStep(1_000, "kg", Number.NaN)).toThrow(RangeError);
  });
});

describe("stepLoad", () => {
  it("moves one step up or down from a load on the grid", () => {
    expect(stepLoad(100_000, "kg", 2.5, 1)).toBe(102_500);
    expect(stepLoad(100_000, "kg", 2.5, -1)).toBe(97_500);
    expect(stepLoad(toGrams(225, "lb"), "lb", 5, 1)).toBe(toGrams(230, "lb"));
    expect(stepLoad(toGrams(225, "lb"), "lb", 5, -1)).toBe(toGrams(220, "lb"));
  });

  it("moves an off-grid load to the nearest grid value in that direction", () => {
    expect(stepLoad(101_000, "kg", 2.5, 1)).toBe(102_500);
    expect(stepLoad(101_000, "kg", 2.5, -1)).toBe(100_000);
  });

  it("never goes below zero", () => {
    expect(stepLoad(0, "kg", 2.5, -1)).toBe(0);
    expect(stepLoad(1_000, "kg", 2.5, -1)).toBe(0);
  });

  it("rejects a step that is not positive", () => {
    expect(() => stepLoad(1_000, "lb", -5, 1)).toThrow(RangeError);
  });

  it("undoes a step up with a step down for any load on the grid", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 400 }), unit, (index, u) => {
        const step = u === "kg" ? 2.5 : 5;
        const load = toGrams(index * step, u);
        const up = stepLoad(load, u, step, 1);
        expect(displayMass(up, u)).toBe((index + 1) * step);
        expect(stepLoad(up, u, step, -1)).toBe(load);
      }),
    );
  });

  it("always lands on the grid and moves in the asked direction", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 500_000 }),
        unit,
        fc.constantFrom<1 | -1>(1, -1),
        (g, u, d) => {
          const step = u === "kg" ? 2.5 : 5;
          const next = stepLoad(g, u, step, d);
          expect(roundToStep(next, u, step)).toBe(next);
          if (d === 1) expect(next).toBeGreaterThan(g);
          else expect(next).toBeLessThan(g);
        },
      ),
    );
  });
});
