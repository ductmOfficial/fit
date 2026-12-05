import { describe, expect, it } from "vitest";

import {
  BUILTIN_EXERCISES,
  builtinExerciseId,
  exerciseRegionWeights,
  findBuiltinExercise,
} from "./builtin-exercises";

describe("built-in exercise library", () => {
  it("has about 40 exercises with unique keys", () => {
    const keys = BUILTIN_EXERCISES.map((e) => e.key);
    expect(keys.length).toBeGreaterThanOrEqual(40);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("uses kebab-case keys and names that fit the column", () => {
    for (const e of BUILTIN_EXERCISES) {
      expect(e.key).toMatch(/^[a-z]+(-[a-z]+)*$/);
      for (const name of [e.name.en, e.name.vi]) {
        expect(name.length).toBeGreaterThan(0);
        expect(name.length).toBeLessThanOrEqual(80);
      }
    }
  });

  it("files cardio machines under the cardio group", () => {
    for (const e of BUILTIN_EXERCISES) {
      expect(e.kind === "cardio").toBe(e.muscleGroup === "cardio");
    }
  });

  it("derives a fixed id from the key", () => {
    expect(builtinExerciseId("deadlift")).toBe("builtin:deadlift");
  });

  it("finds entries by key", () => {
    expect(findBuiltinExercise("bench-press")?.name.vi).toBe("Đẩy ngực nằm");
    expect(findBuiltinExercise("no-such-lift")).toBeUndefined();
    expect(findBuiltinExercise(null)).toBeUndefined();
  });
});

describe("exerciseRegionWeights", () => {
  it("adds secondary regions for built-ins only", () => {
    expect(exerciseRegionWeights({ builtinKey: "bench-press", muscleGroup: "chest" })).toEqual({
      trunk: 1,
      arms: 0.5,
    });
    expect(exerciseRegionWeights({ builtinKey: "leg-press", muscleGroup: "quads" })).toEqual({
      legs: 1,
    });
    expect(exerciseRegionWeights({ builtinKey: null, muscleGroup: "triceps" })).toEqual({
      arms: 1,
    });
  });

  it("names only built-in keys that exist", () => {
    // A renamed key would silently lose its secondary region.
    const keys = new Set(BUILTIN_EXERCISES.map((e) => e.key));
    for (const key of ["bench-press", "dip", "deadlift", "romanian-deadlift", "kettlebell-swing"]) {
      expect(keys.has(key)).toBe(true);
    }
  });
});
