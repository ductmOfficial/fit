import { NO_RECORDS } from "@fit/core";
import type { WorkoutDetail } from "@fit/db";
import { describe, expect, it } from "vitest";

import { REST_KEY, currentRest, readAdjustment, secondsLeft, writeAdjustment } from "./rest";

function detail(exercises: { restS: number; done: (number | null)[] }[]): WorkoutDetail {
  return {
    workout: {} as WorkoutDetail["workout"],
    exercises: exercises.map((e, i) => ({
      id: `we${String(i)}`,
      position: i,
      restS: e.restS,
      exercise: {} as WorkoutDetail["exercises"][number]["exercise"],
      previous: [],
      recordsBefore: NO_RECORDS,
      progression: null,
      sets: e.done.map((ms, j) => ({
        id: `s${String(i)}-${String(j)}`,
        workoutExerciseId: `we${String(i)}`,
        position: j,
        kind: "working" as const,
        weightG: 0,
        reps: 0,
        rpeX10: null,
        durationS: null,
        distanceM: null,
        doneAt: ms === null ? null : new Date(ms),
      })),
    })),
  };
}

describe("currentRest", () => {
  it("follows the most recently completed set and its exercise's rest", () => {
    const timer = currentRest(
      detail([
        { restS: 180, done: [1_000, 5_000] },
        { restS: 60, done: [3_000, null] },
      ]),
      null,
    );
    expect(timer).toEqual({ setId: "s0-1", endsAtMs: 185_000, totalS: 180 });
  });

  it("has no rest before the first set, or for exercises without rest", () => {
    expect(currentRest(detail([{ restS: 120, done: [null] }]), null)).toBeNull();
    expect(currentRest(detail([{ restS: 0, done: [1_000] }]), null)).toBeNull();
  });

  it("applies adjustments for the same set only", () => {
    const d = detail([{ restS: 120, done: [0] }]);
    expect(currentRest(d, { setId: "s0-0", extraS: 30, dismissed: false })?.endsAtMs).toBe(150_000);
    expect(currentRest(d, { setId: "s0-0", extraS: -500, dismissed: false })?.totalS).toBe(0);
    expect(currentRest(d, { setId: "other", extraS: 30, dismissed: true })?.totalS).toBe(120);
    expect(currentRest(d, { setId: "s0-0", extraS: 0, dismissed: true })).toBeNull();
  });
});

describe("secondsLeft", () => {
  it("rounds up and goes negative after the end", () => {
    const timer = { setId: "s", endsAtMs: 10_000, totalS: 10 };
    expect(secondsLeft(timer, 0)).toBe(10);
    expect(secondsLeft(timer, 9_001)).toBe(1);
    expect(secondsLeft(timer, 10_000)).toBe(0);
    expect(secondsLeft(timer, 12_500)).toBe(-2);
  });
});

describe("stored adjustment", () => {
  it("round-trips and ignores anything else", () => {
    expect(readAdjustment()).toBeNull();
    writeAdjustment({ setId: "s", extraS: 15, dismissed: false });
    expect(readAdjustment()).toEqual({ setId: "s", extraS: 15, dismissed: false });
    localStorage.setItem(REST_KEY, JSON.stringify({ setId: 1 }));
    expect(readAdjustment()).toBeNull();
    localStorage.setItem(REST_KEY, "{broken");
    expect(readAdjustment()).toBeNull();
  });
});
