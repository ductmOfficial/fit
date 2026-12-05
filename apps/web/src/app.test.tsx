import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { reloadPreferences } from "./lib/preferences";
import { resetTestDb } from "./test/db";
import { renderAt, stubMatchMedia, systemTheme } from "./test/render";

vi.mock("./db/client", async () => (await import("./test/db")).clientMock);

beforeEach(async () => {
  reloadPreferences();
  stubMatchMedia();
  await resetTestDb();
});

describe("app shell", () => {
  it("opens on the body metrics with the main navigation", async () => {
    await renderAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: "Body metrics" })).toBeVisible();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Metrics" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Library" })).not.toHaveAttribute("aria-current");
    expect(document.title).toBe("fit · Strength training log");
  });

  it("keeps Metrics marked on the body pages and Train on today's page", async () => {
    const user = userEvent.setup();
    await renderAt("/body/bp");
    const nav = await screen.findByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Metrics" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await user.click(within(nav).getByRole("link", { name: "Train" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Today" })).toBeVisible();
    expect(within(nav).getByRole("link", { name: "Train" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Metrics" })).not.toHaveAttribute("aria-current");
  });

  it("moves between pages from the navigation", async () => {
    const user = userEvent.setup();
    const router = await renderAt("/");
    await user.click(await screen.findByRole("link", { name: "Library" }));
    expect(await screen.findByRole("heading", { name: "Exercise library" })).toBeVisible();
    expect(router.state.location.pathname).toBe("/library");
  });

  it("shows a not-found page with a way back", async () => {
    await renderAt("/nowhere");
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Back to your metrics" })).toHaveAttribute("href", "/");
  });
});

describe("settings page", () => {
  it("switches the whole app to Vietnamese", async () => {
    const user = userEvent.setup();
    await renderAt("/settings");
    await user.click(await screen.findByRole("button", { name: /Language/ }));
    await user.click(screen.getByRole("option", { name: "Tiếng Việt" }));
    expect(await screen.findByRole("heading", { name: "Cài đặt" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Bài tập" })).toBeVisible();
    expect(document.documentElement.lang).toBe("vi");
  });

  it("applies the chosen theme and follows the device when asked", async () => {
    const user = userEvent.setup();
    await renderAt("/settings");
    await user.click(await screen.findByRole("button", { name: /Theme/ }));
    await user.click(screen.getByRole("option", { name: "Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.click(screen.getByRole("button", { name: /Theme/ }));
    await user.click(screen.getByRole("option", { name: "Same as the device" }));
    expect(document.documentElement.dataset.theme).toBe("light");

    act(() => {
      for (const listener of systemTheme.listeners) listener({ matches: true });
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
