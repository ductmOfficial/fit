import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  PREFERENCES_KEY,
  applyTheme,
  defaultLocale,
  getPreferences,
  reloadPreferences,
  resolveTheme,
  setPreferences,
  subscribe,
  usePreferences,
} from "./preferences";

beforeEach(() => {
  reloadPreferences();
});

describe("defaultLocale", () => {
  it("picks Vietnamese when the browser lists it", () => {
    expect(defaultLocale(["en-US", "vi-VN"])).toBe("vi");
    expect(defaultLocale(["VI"])).toBe("vi");
    expect(defaultLocale(["en-GB"])).toBe("en");
    expect(defaultLocale([])).toBe("en");
  });
});

describe("stored preferences", () => {
  it("starts from the system theme and the browser language", () => {
    expect(getPreferences()).toEqual({ theme: "system", locale: "en" });
  });

  it("saves changes and reads them back", () => {
    setPreferences({ locale: "vi" });
    setPreferences({ theme: "dark" });
    expect(JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? "")).toEqual({
      theme: "dark",
      locale: "vi",
    });
    reloadPreferences();
    expect(getPreferences()).toEqual({ theme: "dark", locale: "vi" });
  });

  it("ignores unknown or broken stored values", () => {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ theme: "sepia", locale: "fr" }));
    reloadPreferences();
    expect(getPreferences()).toEqual({ theme: "system", locale: "en" });
    localStorage.setItem(PREFERENCES_KEY, "{not json");
    reloadPreferences();
    expect(getPreferences()).toEqual({ theme: "system", locale: "en" });
  });

  it("keeps a choice for the session when storage refuses it", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    setPreferences({ theme: "light" });
    expect(getPreferences().theme).toBe("light");
    spy.mockRestore();
  });

  it("notifies subscribers and stops after unsubscribing", () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);
    setPreferences({ theme: "dark" });
    unsubscribe();
    setPreferences({ theme: "light" });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("follows a change made in another tab", () => {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ theme: "dark", locale: "vi" }));
    window.dispatchEvent(new StorageEvent("storage", { key: "other" }));
    expect(getPreferences().locale).toBe("en");
    window.dispatchEvent(new StorageEvent("storage", { key: PREFERENCES_KEY }));
    expect(getPreferences()).toEqual({ theme: "dark", locale: "vi" });
  });

  it("re-renders components that read them", () => {
    const { result } = renderHook(() => usePreferences());
    act(() => {
      setPreferences({ locale: "vi" });
    });
    expect(result.current.locale).toBe("vi");
  });
});

describe("themes", () => {
  it("resolves the system theme", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("sets data-theme and the browser colour", () => {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);
    applyTheme("dark", false);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(meta.content).toBe("#18181b");
    applyTheme("system", false);
    expect(document.documentElement.dataset.theme).toBe("light");
    meta.remove();
    applyTheme("dark", false);
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
