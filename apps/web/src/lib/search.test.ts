import { describe, expect, it } from "vitest";

import { matchesQuery, normalizeForSearch } from "./search";

describe("search", () => {
  it("drops case and Vietnamese diacritics", () => {
    expect(normalizeForSearch("  Đẩy NGỰC nằm ")).toBe("day nguc nam");
    expect(normalizeForSearch("đùi")).toBe("dui");
  });

  it("matches when every word appears in some field", () => {
    expect(matchesQuery("day nguc", ["Đẩy ngực nằm", "Bench press"])).toBe(true);
    expect(matchesQuery("bench nam", ["Đẩy ngực nằm", "Bench press"])).toBe(true);
    expect(matchesQuery("squat", ["Đẩy ngực nằm", "Bench press"])).toBe(false);
  });

  it("matches everything for an empty query", () => {
    expect(matchesQuery("   ", ["Deadlift"])).toBe(true);
  });
});
