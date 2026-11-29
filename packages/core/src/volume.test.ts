import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { setVolume, totalVolume, type SetLoad } from "./volume.js";

describe("setVolume", () => {
  it("multiplies load by reps", () => {
    expect(setVolume({ weightG: 100_000, reps: 5 })).toBe(500_000);
    expect(setVolume({ weightG: 0, reps: 12 })).toBe(0);
  });

  it("rejects invalid sets", () => {
    expect(() => setVolume({ weightG: 100.5, reps: 5 })).toThrow(RangeError);
    expect(() => setVolume({ weightG: 100, reps: -1 })).toThrow(RangeError);
  });
});

describe("totalVolume", () => {
  it("adds working sets and leaves warm-ups out", () => {
    const sets: SetLoad[] = [
      { weightG: 60_000, reps: 5, kind: "warmup" },
      { weightG: 100_000, reps: 5, kind: "working" },
      { weightG: 100_000, reps: 4, kind: "working" },
    ];
    expect(totalVolume(sets)).toBe(900_000);
    expect(totalVolume([])).toBe(0);
  });

  it("does not depend on the order of sets", () => {
    const set = fc.record({
      weightG: fc.integer({ min: 0, max: 300_000 }),
      reps: fc.integer({ min: 0, max: 30 }),
      kind: fc.constantFrom<SetLoad["kind"]>("warmup", "working"),
    });
    fc.assert(
      fc.property(fc.array(set, { maxLength: 30 }), (sets) => {
        expect(totalVolume([...sets].reverse())).toBe(totalVolume(sets));
      }),
    );
  });
});
