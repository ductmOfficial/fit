import { describe, expect, it } from "vitest";

import { translate } from "../i18n/translate";
import { clock, describeSeconds } from "./duration";

describe("describeSeconds", () => {
  it.each([
    [0, "No rest"],
    [45, "45 s"],
    [120, "2 min"],
    [90, "1 min 30 s"],
  ])("describes %i seconds", (seconds, text) => {
    expect(translate("en", ...describeSeconds(seconds))).toBe(text);
  });
});

describe("clock", () => {
  it("formats minutes and seconds", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(95)).toBe("1:35");
    expect(clock(59.9)).toBe("0:59");
    expect(clock(-7)).toBe("−0:07");
  });
});
