import { BUILTIN_EXERCISES, builtinExerciseId, type Exercise } from "@fit/db";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "./app";
import { reloadPreferences } from "./lib/preferences";
import { createAppRouter } from "./routes";

const library: Exercise[] = BUILTIN_EXERCISES.map((e) => ({
  id: builtinExerciseId(e.key),
  builtinKey: e.key,
  name: e.name.en,
  kind: e.kind,
  equipment: e.equipment,
  muscleGroup: e.muscleGroup,
  archivedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  deletedAt: null,
}));

const state = vi.hoisted(() => ({
  exercises: { isPending: false, isError: false, data: [] as unknown[] },
}));

vi.mock("./db/queries", () => ({ useExercises: () => state.exercises }));

let systemDark = false;
const changeListeners: ((event: { matches: boolean }) => void)[] = [];

beforeEach(() => {
  reloadPreferences();
  systemDark = false;
  changeListeners.length = 0;
  state.exercises = { isPending: false, isError: false, data: library };
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: systemDark,
      addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => {
        changeListeners.push(listener);
      },
      removeEventListener: vi.fn(),
    })),
  );
});

async function renderAt(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  render(<App router={router} queryClient={new QueryClient()} />);
  await router.load();
  return router;
}

describe("app shell", () => {
  it("shows today's page with the main navigation", async () => {
    await renderAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: "Today" })).toBeVisible();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Today" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Library" })).not.toHaveAttribute("aria-current");
    expect(document.title).toBe("fit · Strength training log");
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
    expect(screen.getByRole("link", { name: "Back to today" })).toHaveAttribute("href", "/");
  });
});

describe("library page", () => {
  it("lists every exercise with its equipment and muscle group", async () => {
    await renderAt("/library");
    expect(await screen.findByText(`${String(library.length)} exercises`)).toBeVisible();
    const item = screen.getByText("Bench press").closest("li");
    expect(item).toHaveTextContent("Barbell · Chest");
  });

  it("filters as you type and says when nothing matches", async () => {
    const user = userEvent.setup();
    await renderAt("/library");
    const search = await screen.findByRole("searchbox", { name: "Search exercises" });
    await user.type(search, "curl");
    expect(screen.getByText("4 exercises")).toBeVisible();
    await user.clear(search);
    await user.type(search, "zzz");
    expect(screen.getByText("No exercise matches “zzz”.")).toBeVisible();
    expect(screen.queryAllByRole("listitem").filter((li) => li.closest("main"))).toHaveLength(0);
  });

  it("shows loading and error states", async () => {
    state.exercises = { isPending: true, isError: false, data: [] };
    await renderAt("/library");
    expect(await screen.findByText("Loading the library…")).toBeVisible();
  });

  it("says when the library could not be loaded", async () => {
    state.exercises = { isPending: false, isError: true, data: [] };
    await renderAt("/library");
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be loaded");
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
      for (const listener of changeListeners) listener({ matches: true });
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
