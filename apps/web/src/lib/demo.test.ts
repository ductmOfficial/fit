import { afterEach, describe, expect, it, vi } from "vitest";

import { detectDemo, isDemo, leaveDemo } from "./demo";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("demo mode", () => {
  it("starts from ?demo and lasts for the tab", () => {
    expect(detectDemo("")).toBe(false);
    expect(detectDemo("?demo")).toBe(true);
    expect(detectDemo("")).toBe(true);
    expect(isDemo()).toBe(true);
  });

  it("works for this page even without session storage", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(detectDemo("?demo=1")).toBe(true);
  });

  it("leaves for the real data", () => {
    const assign = vi.fn();
    sessionStorage.setItem("fit:demo", "1");
    vi.spyOn(Storage.prototype, "removeItem").mockImplementationOnce(() => {
      throw new Error("blocked");
    });
    leaveDemo(assign);
    expect(assign).toHaveBeenCalledWith("/");
    vi.restoreAllMocks();
    sessionStorage.removeItem("fit:demo");
    expect(isDemo()).toBe(false);
  });
});
