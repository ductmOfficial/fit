import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { reloadPreferences, setPreferences } from "../lib/preferences";
import { MESSAGES } from "./messages";
import { translate, useT } from "./translate";

describe("messages", () => {
  it("has a non-empty Vietnamese text for every English key", () => {
    for (const key of Object.keys(MESSAGES.en) as (keyof typeof MESSAGES.en)[]) {
      expect(MESSAGES.vi[key].trim()).not.toBe("");
    }
  });

  it("keeps the same placeholders in both languages", () => {
    const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(MESSAGES.en) as (keyof typeof MESSAGES.en)[]) {
      expect(placeholders(MESSAGES.vi[key])).toEqual(placeholders(MESSAGES.en[key]));
    }
  });
});

describe("translate", () => {
  it("fills placeholders and leaves unknown ones", () => {
    expect(translate("en", "library.count", { count: 43 })).toBe("43 exercises");
    expect(translate("vi", "library.count", { count: 43 })).toBe("43 bài tập");
    expect(translate("en", "library.count")).toBe("{count} exercises");
    expect(translate("en", "library.count", { other: 1 })).toBe("{count} exercises");
  });

  it("follows the current language in components", () => {
    reloadPreferences();
    const { result } = renderHook(() => useT());
    expect(result.current("nav.today")).toBe("Today");
    act(() => {
      setPreferences({ locale: "vi" });
    });
    expect(result.current("nav.today")).toBe("Hôm nay");
  });
});
