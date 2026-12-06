import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { NO_RECORDS, recordsBeaten, recordsOf, sessionRecords, sessionStats } from "./records.js";
import type { SetLoad } from "./volume.js";

const w = (kg: number, reps: number): SetLoad => ({ weightG: kg * 1000, reps, kind: "working" });
const warm = (kg: number, reps: number): SetLoad => ({ weightG: kg * 1000, reps, kind: "warmup" });

describe("recordsOf", () => {
  it("finds the heaviest load, best 1RM and best session volume", () => {
    const records = recordsOf([
      [warm(60, 10), w(100, 5), w(100, 5)],
      [w(110, 1), w(90, 10)],
    ]);
    expect(records).toEqual({
      heaviestG: 110_000,
      bestOneRepMaxG: 120_000, // 90 kg × 10 → 120 kg
      bestSessionVolume: 1_010_000, // 110 + 900
    });
  });

  it("has no records without qualifying sets", () => {
    expect(recordsOf([])).toEqual(NO_RECORDS);
    expect(recordsOf([[warm(100, 5), w(0, 10), w(100, 0)]])).toEqual(NO_RECORDS);
  });

  it("only grows when sessions are added", () => {
    const set = fc
      .record({ kg: fc.integer({ min: 0, max: 300 }), reps: fc.integer({ min: 0, max: 20 }) })
      .map(({ kg, reps }) => w(kg, reps));
    const session = fc.array(set, { maxLength: 6 });
    fc.assert(
      fc.property(fc.array(session, { maxLength: 5 }), session, (sessions, extra) => {
        const before = recordsOf(sessions);
        const after = recordsOf([...sessions, extra]);
        for (const key of ["heaviestG", "bestOneRepMaxG", "bestSessionVolume"] as const) {
          if (before[key] !== null) expect(after[key]).toBeGreaterThanOrEqual(before[key]);
        }
      }),
    );
  });
});

describe("recordsBeaten", () => {
  const before = recordsOf([[w(100, 5)]]); // heaviest 100, 1RM 116.7

  it("spots a heavier load and a better estimate", () => {
    expect(recordsBeaten(w(102.5, 1), before)).toEqual(["heaviest"]);
    expect(recordsBeaten(w(100, 6), before)).toEqual(["oneRepMax"]);
    expect(recordsBeaten(w(105, 5), before)).toEqual(["heaviest", "oneRepMax"]);
    expect(recordsBeaten(w(100, 5), before)).toEqual([]);
  });

  it("counts the first loaded set ever, but never warm-ups or empty sets", () => {
    expect(recordsBeaten(w(40, 8), NO_RECORDS)).toEqual(["heaviest", "oneRepMax"]);
    expect(recordsBeaten(w(40, 20), NO_RECORDS)).toEqual(["heaviest"]);
    expect(recordsBeaten(warm(200, 1), before)).toEqual([]);
    expect(recordsBeaten(w(0, 20), before)).toEqual([]);
  });
});

describe("sessionRecords", () => {
  const before = recordsOf([[w(100, 5)]]); // heaviest 100, 1RM 116.7

  it("counts a new best once, not on every set that repeats it", () => {
    const sets = [w(105, 5), w(105, 5), w(105, 4)];
    const records = sessionRecords(sets, before);
    expect(sets.map((s) => records.get(s) ?? [])).toEqual([["heaviest", "oneRepMax"], [], []]);
  });

  it("counts each set that beats the ones before it in the session", () => {
    const sets = [warm(60, 10), w(102.5, 3), w(100, 8), w(105, 1), w(90, 5)];
    const records = sessionRecords(sets, before);
    expect(sets.map((s) => records.get(s) ?? [])).toEqual([
      [],
      ["heaviest"],
      ["oneRepMax"], // 100 × 8 → 126.7 kg
      ["heaviest"],
      [],
    ]);
  });

  it("starts from nothing in the first session", () => {
    const sets = [w(40, 8), w(40, 8), w(45, 8)];
    expect(sets.map((s) => sessionRecords(sets, NO_RECORDS).get(s) ?? [])).toEqual([
      ["heaviest", "oneRepMax"],
      [],
      ["heaviest", "oneRepMax"],
    ]);
  });
});

describe("sessionStats", () => {
  it("summarises one session", () => {
    expect(sessionStats([warm(60, 10), w(100, 5), w(100, 3)])).toEqual({
      oneRepMaxG: 116_667,
      volume: 800_000,
      heaviestG: 100_000,
    });
    expect(sessionStats([])).toEqual({ oneRepMaxG: null, volume: 0, heaviestG: null });
  });
});
