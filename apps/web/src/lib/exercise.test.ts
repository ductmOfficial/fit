import { describe, expect, it } from "vitest";

import { exerciseName } from "./exercise";

describe("exerciseName", () => {
  it("translates a built-in exercise", () => {
    const row = { builtinKey: "bench-press", name: "Bench press" };
    expect(exerciseName(row, "vi")).toBe("Đẩy ngực nằm");
    expect(exerciseName(row, "en")).toBe("Bench press");
  });

  it("keeps the name of a renamed built-in or a custom exercise", () => {
    expect(exerciseName({ builtinKey: "bench-press", name: "Paused bench" }, "vi")).toBe(
      "Paused bench",
    );
    expect(exerciseName({ builtinKey: null, name: "Zercher squat" }, "vi")).toBe("Zercher squat");
  });
});
