import { describe, expect, it } from "vitest";

import { fromLocalDay, toLocalDay } from "./day";

describe("local days", () => {
  it("formats and parses calendar days in local time", () => {
    expect(toLocalDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(fromLocalDay("2026-11-29")).toEqual(new Date(2026, 10, 29));
    expect(toLocalDay(fromLocalDay("2026-02-28"))).toBe("2026-02-28");
  });
});
