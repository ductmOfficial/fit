import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { reloadPreferences } from "../lib/preferences";
import { resetTestDb } from "../test/db";
import { renderAt, stubMatchMedia } from "../test/render";

vi.mock("../db/client", async () => (await import("../test/db")).clientMock);

beforeEach(async () => {
  reloadPreferences();
  stubMatchMedia();
  await resetTestDb();
});

describe("demo mode in the app", () => {
  it("invites a new visitor to try sample data", async () => {
    await renderAt("/");
    const link = await screen.findByRole("link", {
      name: "Try it with eight weeks of sample data",
    });
    expect(link).toHaveAttribute("href", "/?demo");
    expect(screen.queryByRole("region", { name: "Demo" })).toBeNull();
  });

  it("shows a banner, hides the invitation and has no sync", async () => {
    sessionStorage.setItem("fit:demo", "1");
    await renderAt("/settings");
    const banner = await screen.findByRole("region", { name: "Demo" });
    expect(within(banner).getByRole("button", { name: "Leave demo" })).toBeVisible();
    expect(screen.getByText("Sync is not available in the demo.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Turn on sync" })).toBeNull();
  });
});
