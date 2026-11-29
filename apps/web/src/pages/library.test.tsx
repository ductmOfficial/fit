import { BUILTIN_EXERCISES, newId, workout, workoutExercise, type Db } from "@fit/db";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { reloadPreferences } from "../lib/preferences";
import { resetTestDb, setTestDb } from "../test/db";
import { renderAt, stubMatchMedia } from "../test/render";

vi.mock("../db/client", async () => (await import("../test/db")).clientMock);

let db: Db;

beforeEach(async () => {
  reloadPreferences();
  stubMatchMedia();
  db = await resetTestDb();
});

const total = BUILTIN_EXERCISES.length;

/** The first element, failing the test when there is none. */
function first<T>(items: readonly T[]): T {
  const [item] = items;
  if (item === undefined) throw new Error("expected at least one element");
  return item;
}

function row(name: string) {
  const item = screen.getByText(name, { exact: true }).closest("li");
  if (!item) throw new Error(`no row for ${name}`);
  return item;
}

describe("library list", () => {
  it("lists every exercise with its equipment and muscle group", async () => {
    await renderAt("/library");
    expect(await screen.findByText(`${String(total)} exercises`)).toBeVisible();
    expect(row("Bench press")).toHaveTextContent("Barbell · Chest");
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
  });

  it("shows loading and error states", async () => {
    setTestDb(new Promise(() => undefined));
    await renderAt("/library");
    expect(await screen.findByText("Loading the library…")).toBeVisible();
  });

  it("says when the library could not be loaded", async () => {
    setTestDb(Promise.reject(new Error("no database")));
    await renderAt("/library");
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be loaded");
  });
});

describe("editing the library", () => {
  it("adds a custom exercise", async () => {
    const user = userEvent.setup();
    await renderAt("/library");
    await user.click(await screen.findByRole("button", { name: "New exercise" }));
    const dialog = screen.getByRole("dialog", { name: "New exercise" });
    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "Zercher squat");
    await user.click(within(dialog).getByRole("button", { name: /Muscle group/ }));
    await user.click(screen.getByRole("option", { name: "Quads" }));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(await screen.findByText(`${String(total + 1)} exercises`)).toBeVisible();
    expect(row("Zercher squat")).toHaveTextContent("Barbell · Quads");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks for a name before saving", async () => {
    const user = userEvent.setup();
    await renderAt("/library");
    await user.click(await screen.findByRole("button", { name: "New exercise" }));
    const dialog = screen.getByRole("dialog");
    const name = within(dialog).getByRole("textbox", { name: "Name" });
    await user.type(name, "   ");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(name).toHaveAccessibleDescription("Enter a name.");
    await user.clear(name);
    await user.type(name, "x".repeat(81));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(name).toHaveAccessibleDescription("Use at most 80 characters.");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renames a built-in exercise but keeps its translation when saved unchanged", async () => {
    const user = userEvent.setup();
    await renderAt("/library");
    await user.click(await screen.findByRole("button", { name: "Edit Deadlift" }));
    let dialog = screen.getByRole("dialog", { name: "Edit exercise" });
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Deadlift", { exact: true })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Edit Deadlift" }));
    dialog = screen.getByRole("dialog");
    const name = within(dialog).getByRole("textbox", { name: "Name" });
    await user.clear(name);
    await user.type(name, "Sumo deadlift");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Sumo deadlift")).toBeVisible();
  });

  it("archives an exercise and restores it from the archived view", async () => {
    const user = userEvent.setup();
    await renderAt("/library");
    await user.click(await screen.findByRole("button", { name: "Edit Dip" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Archive" }));
    expect(await screen.findByText(`${String(total - 1)} exercises`)).toBeVisible();

    await user.click(screen.getByRole("checkbox", { name: "Show archived" }));
    expect(await screen.findByText(`${String(total)} exercises`)).toBeVisible();
    expect(row("Dip")).toHaveTextContent("Archived");
    await user.click(screen.getByRole("button", { name: "Edit Dip" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Restore" }));
    await user.click(screen.getByRole("checkbox", { name: "Show archived" }));
    expect(await screen.findByText(`${String(total)} exercises`)).toBeVisible();
  });

  it("deletes an unused custom exercise after confirming", async () => {
    const user = userEvent.setup();
    await renderAt("/library");
    await user.click(await screen.findByRole("button", { name: "New exercise" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Belt squat");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(await screen.findByRole("button", { name: "Edit Belt squat" }));

    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(within(dialog).getByText("Delete “Belt squat”? This cannot be undone.")).toBeVisible();
    await user.click(first(within(dialog).getAllByRole("button", { name: "Cancel" })));
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await user.click(first(within(dialog).getAllByRole("button", { name: "Delete" })));
    expect(await screen.findByText(`${String(total)} exercises`)).toBeVisible();
    expect(screen.queryByText("Belt squat")).not.toBeInTheDocument();
  });

  it("explains why an exercise with history cannot be deleted", async () => {
    const user = userEvent.setup();
    await renderAt("/library");
    await user.click(await screen.findByRole("button", { name: "New exercise" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Belt squat");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(await screen.findByRole("button", { name: "Edit Belt squat" }));
    const created = first(
      (await db.query.exercise.findMany()).filter((e) => e.name === "Belt squat"),
    );
    const workoutId = newId();
    await db.insert(workout).values({ id: workoutId, startedAt: new Date() });
    await db
      .insert(workoutExercise)
      .values({ id: newId(), workoutId, exerciseId: created.id, position: 0 });

    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await user.click(first(within(dialog).getAllByRole("button", { name: "Delete" })));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("can only be archived");
  });

  it("offers no delete for built-in exercises", async () => {
    const user = userEvent.setup();
    await renderAt("/library");
    await user.click(await screen.findByRole("button", { name: "Edit Dip" }));
    expect(within(screen.getByRole("dialog")).queryByRole("button", { name: "Delete" })).toBeNull();
  });
});
