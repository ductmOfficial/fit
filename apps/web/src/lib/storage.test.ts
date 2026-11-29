import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestPersistence, usePersistence } from "./storage";

function stubStorage(storage: Partial<StorageManager>) {
  Object.defineProperty(navigator, "storage", { value: storage, configurable: true });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "storage");
});

describe("storage persistence", () => {
  it("reports storage that is already persistent", async () => {
    stubStorage({ persisted: () => Promise.resolve(true), persist: vi.fn() });
    expect(await requestPersistence()).toBe("persistent");
  });

  it("asks once and reports the browser's answer", async () => {
    stubStorage({ persisted: () => Promise.resolve(false), persist: () => Promise.resolve(false) });
    expect(await requestPersistence()).toBe("best-effort");
    stubStorage({ persisted: () => Promise.resolve(false), persist: () => Promise.resolve(true) });
    expect(await requestPersistence()).toBe("persistent");
  });

  it("says unknown when the browser cannot tell", async () => {
    Reflect.deleteProperty(navigator, "storage");
    expect("storage" in navigator).toBe(false);
    expect(await requestPersistence()).toBe("unknown");
    stubStorage({ persisted: () => Promise.reject(new Error("no")), persist: vi.fn() });
    expect(await requestPersistence()).toBe("unknown");
  });

  it("feeds components", async () => {
    stubStorage({ persisted: () => Promise.resolve(true), persist: vi.fn() });
    const { result } = renderHook(() => usePersistence());
    await waitFor(() => {
      expect(result.current).toBe("persistent");
    });
  });
});
