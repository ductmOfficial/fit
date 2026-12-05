import { builtinExerciseId, createTemplate, getTemplate, listTemplates, type Db } from "@fit/db";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { reloadPreferences } from "../lib/preferences";
import { resetTestDb } from "../test/db";
import { renderAt, stubMatchMedia } from "../test/render";

vi.mock("../db/client", async () => (await import("../test/db")).clientMock);

let db: Db;

beforeEach(async () => {
  reloadPreferences();
  stubMatchMedia();
  db = await resetTestDb();
});

function parentOf(element: HTMLElement): HTMLElement {
  if (!element.parentElement) throw new Error("element has no parent");
  return element.parentElement;
}

async function pick(user: ReturnType<typeof userEvent.setup>, query: string, name: string) {
  await user.click(screen.getByRole("button", { name: "Add exercise" }));
  const picker = screen.getByRole("dialog", { name: "Add exercise" });
  await user.type(within(picker).getByRole("searchbox", { name: "Search exercises" }), query);
  await user.click(await within(picker).findByRole("button", { name: new RegExp(`^${name}`) }));
}

describe("templates on the Today page", () => {
  it("invites the user to create one", async () => {
    await renderAt("/today");
    expect(await screen.findByText(/No templates yet/)).toBeVisible();
    expect(screen.getByRole("link", { name: "New template" })).toHaveAttribute(
      "href",
      "/templates/new",
    );
  });

  it("lists templates with their exercises", async () => {
    await createTemplate(db, {
      name: "Push",
      items: [
        {
          exerciseId: builtinExerciseId("bench-press"),
          targetSets: 3,
          repsMin: 5,
          repsMax: 8,
          restS: 120,
        },
        {
          exerciseId: builtinExerciseId("dip"),
          targetSets: 3,
          repsMin: null,
          repsMax: null,
          restS: 90,
        },
      ],
    });
    await createTemplate(db, { name: "Empty", items: [] });
    await renderAt("/today");
    const push = (await screen.findByText("Push")).closest("li");
    expect(push).toHaveTextContent("Bench press · Dip");
    expect(screen.getByText("Empty").closest("li")).toHaveTextContent(
      "Add the exercises of this workout.",
    );
    expect(screen.getByRole("link", { name: "Edit Push" })).toBeVisible();
  });
});

describe("template editor", () => {
  it("builds a template from the library and saves it", async () => {
    const user = userEvent.setup();
    const router = await renderAt("/templates/new");
    expect(await screen.findByRole("heading", { name: "New template" })).toBeVisible();
    expect(screen.getByText("Add the exercises of this workout.")).toBeVisible();

    await user.type(screen.getByRole("textbox", { name: "Template name" }), "Push");
    await pick(user, "bench", "Bench press");
    await pick(user, "dip", "Dip");

    const bench = screen.getByRole("listitem", { name: "Bench press" });
    await user.type(within(bench).getByRole("textbox", { name: "Reps from" }), "5");
    await user.type(within(bench).getByRole("textbox", { name: "Reps to" }), "8");
    await user.click(within(bench).getByRole("button", { name: /Rest/ }));
    await user.click(screen.getByRole("option", { name: "3 min" }));

    // Dip first, then bench press.
    await user.click(screen.getByRole("button", { name: "Move Dip up" }));
    expect(screen.getByRole("button", { name: "Move Dip up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Bench press down" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("heading", { name: "Today" })).toBeVisible();
    expect(router.state.location.pathname).toBe("/today");

    const [saved] = await listTemplates(db);
    expect(saved?.items.map((i) => [i.exercise.builtinKey, i.repsMin, i.repsMax, i.restS])).toEqual(
      [
        ["dip", null, null, 120],
        ["bench-press", 5, 8, 180],
      ],
    );
  });

  it("shows what is wrong before saving", async () => {
    const user = userEvent.setup();
    await renderAt("/templates/new");
    await pick(user, "squat", "Back squat");
    const squat = screen.getByRole("listitem", { name: "Back squat" });
    const sets = within(squat).getByRole("textbox", { name: "Sets" });
    await user.clear(sets);
    await user.type(within(squat).getByRole("textbox", { name: "Reps from" }), "10");
    await user.type(within(squat).getByRole("textbox", { name: "Reps to" }), "5");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("textbox", { name: "Template name" })).toHaveAccessibleDescription(
      "Enter a name.",
    );
    expect(sets).toHaveAccessibleDescription("1 to 20 sets.");
    expect(within(squat).getByRole("textbox", { name: "Reps to" })).toHaveAccessibleDescription(
      "Ends below its start.",
    );
    await user.type(within(squat).getByRole("textbox", { name: "Reps from" }), "0000");
    expect(within(squat).getByRole("textbox", { name: "Reps from" })).toHaveAccessibleDescription(
      "A whole number of reps.",
    );
    expect(await listTemplates(db)).toEqual([]);
  });

  it("edits, removes a row and deletes a template", async () => {
    const id = await createTemplate(db, {
      name: "Legs",
      notes: "Belt on",
      items: [
        {
          exerciseId: builtinExerciseId("back-squat"),
          targetSets: 5,
          repsMin: 5,
          repsMax: 5,
          restS: 180,
        },
        {
          exerciseId: builtinExerciseId("leg-curl"),
          targetSets: 3,
          repsMin: 10,
          repsMax: 12,
          restS: 60,
        },
      ],
    });
    const user = userEvent.setup();
    await renderAt(`/templates/${id}`);
    expect(await screen.findByRole("heading", { name: "Edit template" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue("Belt on");
    await user.click(screen.getByRole("button", { name: "Remove Lying leg curl" }));
    const name = screen.getByRole("textbox", { name: "Template name" });
    await user.clear(name);
    await user.type(name, "Squat day");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Today" });
    const saved = await getTemplate(db, id);
    expect(saved?.name).toBe("Squat day");
    expect(saved?.items).toHaveLength(1);

    await user.click(screen.getByRole("link", { name: "Edit Squat day" }));
    await user.click(await screen.findByRole("button", { name: "Delete template" }));
    const question = screen.getByText("Delete “Squat day”? Past workouts keep their sets.");
    const confirm = parentOf(question);
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(question).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete template" }));
    const again = parentOf(screen.getByText(/Past workouts keep their sets/));
    await user.click(within(again).getByRole("button", { name: "Delete template" }));
    expect(await screen.findByText(/No templates yet/)).toBeVisible();
  });

  it("cancels back to Today without saving", async () => {
    const user = userEvent.setup();
    await renderAt("/templates/new");
    await user.type(await screen.findByRole("textbox", { name: "Template name" }), "Pull");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("heading", { name: "Today" })).toBeVisible();
    expect(await listTemplates(db)).toEqual([]);
  });

  it("says when a template no longer exists", async () => {
    await renderAt("/templates/gone");
    expect(await screen.findByRole("alert")).toHaveTextContent("This template no longer exists.");
  });
});
