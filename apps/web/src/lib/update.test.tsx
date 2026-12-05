import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { resetTestDb } from "../test/db";
import { renderAt, stubMatchMedia } from "../test/render";
import { reloadPreferences } from "./preferences";
import { setUpdateReady } from "./update";

vi.mock("../db/client", async () => (await import("../test/db")).clientMock);

beforeEach(async () => {
  reloadPreferences();
  stubMatchMedia();
  await resetTestDb();
});

describe("update notice", () => {
  it("offers to reload when a new version is waiting", async () => {
    const user = userEvent.setup();
    await renderAt("/");
    await screen.findByRole("heading", { name: "Body metrics" });
    expect(screen.queryByText("A new version is ready.")).toBeNull();
    const reload = vi.fn();
    act(() => {
      setUpdateReady(reload);
    });
    await user.click(screen.getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
