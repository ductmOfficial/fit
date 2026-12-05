import { describe, expect, it } from "vitest";

import { SCAN_FIELDS, toDisplay, toStored, unitOf } from "./scan-fields";

const field = (key: string) => {
  const found = SCAN_FIELDS.find((f) => f.key === key);
  if (!found) throw new Error(key);
  return found;
};

describe("scan fields", () => {
  it.each([
    ["weightG", 78.3, 78_300],
    ["mineralG", 3.4, 3400],
    ["pbfX10", 22.8, 228],
    ["whrX100", 0.86, 86],
    ["waterMl", 41.2, 41_200],
    ["heightMm", 175.4, 1754],
    ["bmrKcal", 1610, 1610],
    ["adjustFatG", -5.2, -5200],
  ])("stores %s %f as %i and reads it back", (key, typed, stored) => {
    const f = field(key);
    expect(toStored(f, typed, "kg")).toBe(stored);
    expect(toDisplay(f, stored, "kg")).toBeCloseTo(typed, 5);
  });

  it("converts masses to pounds for display", () => {
    expect(toDisplay(field("fatMassG"), 19_600, "lb")).toBeCloseTo(43.21, 1);
    expect(toStored(field("fatMassG"), 43.2, "lb")).toBe(19_595);
    expect(unitOf(field("fatMassG"), "lb")).toBe("lb");
    expect(unitOf(field("pbfX10"), "lb")).toBe("%");
    expect(unitOf(field("visceralLevel"), "kg")).toBe("");
  });
});
