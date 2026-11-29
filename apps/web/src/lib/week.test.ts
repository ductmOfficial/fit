import { describe, expect, it } from "vitest";

import { groupByWeek, startOfWeek } from "./week";

describe("startOfWeek", () => {
  it("goes back to Monday at midnight, local time", () => {
    expect(startOfWeek(new Date(2026, 10, 29, 18, 30))).toEqual(new Date(2026, 10, 23));
    expect(startOfWeek(new Date(2026, 10, 23, 0, 5))).toEqual(new Date(2026, 10, 23));
    expect(startOfWeek(new Date(2026, 11, 2, 7))).toEqual(new Date(2026, 10, 30));
  });
});

describe("groupByWeek", () => {
  it("groups consecutive items of the same week", () => {
    const days = [new Date(2026, 10, 29), new Date(2026, 10, 24), new Date(2026, 10, 20)];
    expect(groupByWeek(days, (d) => d).map((g) => [g.weekStart.getDate(), g.items.length])).toEqual(
      [
        [23, 2],
        [16, 1],
      ],
    );
    expect(groupByWeek([], (d: Date) => d)).toEqual([]);
  });
});
