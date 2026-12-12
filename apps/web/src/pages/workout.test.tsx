import {
  builtinExerciseId,
  createTemplate,
  finishWorkout,
  getActiveWorkout,
  getWorkout,
  addExerciseToWorkout,
  saveSettings,
  startWorkout,
  updateSet,
  type Db,
} from "@fit/db";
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

const bench = builtinExerciseId("bench-press");

async function pushTemplate() {
  return createTemplate(db, {
    name: "Push",
    items: [{ exerciseId: bench, targetSets: 3, repsMin: 5, repsMax: 8, restS: 180 }],
  });
}

/** A finished bench session: 3 × `reps` at 100 kg. */
async function benchHistory(reps = 5) {
  const id = await startWorkout(db, { now: new Date("2026-11-25T07:00:00Z") });
  await addExerciseToWorkout(db, id, bench);
  const sets = (await getWorkout(db, id))?.exercises[0]?.sets ?? [];
  for (const set of sets) await updateSet(db, set.id, { weightG: 100_000, reps, done: true });
  await finishWorkout(db, id, new Date("2026-11-25T08:00:00Z"));
}

function firstOf<T>(items: readonly T[]): T {
  const [item] = items;
  if (item === undefined) throw new Error("expected at least one element");
  return item;
}

async function activeSets() {
  const active = await getActiveWorkout(db);
  if (!active) throw new Error("no active workout");
  return (await getWorkout(db, active.id))?.exercises.flatMap((e) => e.sets) ?? [];
}

describe("starting from Today", () => {
  it("suggests one load step up when every set reached the top of the range", async () => {
    await benchHistory(8);
    await pushTemplate();
    const user = userEvent.setup();
    await renderAt("/today");
    await user.click(await screen.findByRole("button", { name: "Start Push" }));
    expect(await screen.findByText("Up 2.5 kg")).toBeVisible();
    expect(
      screen.getByText("Every set reached 8 reps last time, so the load goes up one step."),
    ).toBeVisible();
    const set1 = screen.getByRole("listitem", { name: "Set 1" });
    expect(
      within(set1).getByRole("button", { name: "Load 102.5 kg, set 1. Edit set" }),
    ).toBeVisible();
    expect(within(set1).getByRole("button", { name: "5 reps, set 1. Edit set" })).toBeVisible();
  });

  it("starts a template prefilled from the last session and logs a set in one tap", async () => {
    await benchHistory();
    await pushTemplate();
    const user = userEvent.setup();
    const router = await renderAt("/today");
    await user.click(await screen.findByRole("button", { name: "Start Push" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Push" })).toBeVisible();
    expect(router.state.location.pathname).toBe("/workout");
    expect(screen.getByText("Last time: 100 kg × 5, 100 kg × 5, 100 kg × 5")).toBeVisible();
    // 5 reps is short of the top of the 5–8 range: the load stays.
    expect(screen.queryByText(/^Up /)).toBeNull();

    const set1 = screen.getByRole("listitem", { name: "Set 1" });
    expect(
      within(set1).getByRole("button", { name: "Load 100 kg, set 1. Edit set" }),
    ).toBeVisible();
    await user.click(within(set1).getByRole("button", { name: "Set 1 done" }));
    expect(
      await within(set1).findByRole("button", { name: "Set 1 done", pressed: true }),
    ).toBeVisible();
    expect((await activeSets())[0]).toMatchObject({ weightG: 100_000, reps: 5 });
  });

  it("starts an empty workout and shows it as in progress on Today", async () => {
    const user = userEvent.setup();
    await renderAt("/today");
    await user.click(await screen.findByRole("button", { name: "Start empty workout" }));
    expect(await screen.findByText("Add the first exercise.")).toBeVisible();
    await user.click(screen.getByRole("link", { name: "Train" }));
    expect(await screen.findByText("Workout in progress")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Start empty workout" })).toBeNull();
    await user.click(screen.getByRole("link", { name: "Resume workout" }));
    expect(await screen.findByRole("heading", { name: "Workout" })).toBeVisible();
  });
});

describe("logging", () => {
  it("steps load and reps, one tap each, in the chosen unit", async () => {
    await benchHistory();
    await saveSettings(db, { unit: "lb" });
    await startWorkout(db, { templateId: await pushTemplate() });
    const user = userEvent.setup();
    await renderAt("/workout");
    const set1 = await screen.findByRole("listitem", { name: "Set 1" });
    expect(await within(set1).findByRole("button", { name: /Load 220.5 lb/ })).toBeVisible();

    await user.click(within(set1).getByRole("button", { name: "More load, set 1" }));
    await user.click(within(set1).getByRole("button", { name: "More load, set 1" }));
    await user.click(within(set1).getByRole("button", { name: "Fewer reps, set 1" }));
    expect(await within(set1).findByRole("button", { name: /Load 230 lb/ })).toBeVisible();
    expect(within(set1).getByRole("button", { name: "4 reps, set 1. Edit set" })).toBeVisible();
    await user.click(within(set1).getByRole("button", { name: "Less load, set 1" }));
    await user.click(within(set1).getByRole("button", { name: "More reps, set 1" }));
    expect(await within(set1).findByRole("button", { name: /Load 225 lb/ })).toBeVisible();
    expect(within(set1).getByRole("button", { name: "5 reps, set 1. Edit set" })).toBeVisible();
  });

  it("edits a set in full: load, reps, RPE and warm-up", async () => {
    await startWorkout(db, { templateId: await pushTemplate() });
    const user = userEvent.setup();
    await renderAt("/workout");
    const set1 = await screen.findByRole("listitem", { name: "Set 1" });
    await user.click(within(set1).getByRole("button", { name: /^Load .* Edit set$/ }));
    const dialog = screen.getByRole("dialog", { name: "Edit set 1" });
    const load = within(dialog).getByRole("textbox", { name: "Load (kg)" });
    await user.clear(load);
    await user.type(load, "62,5");
    const reps = within(dialog).getByRole("textbox", { name: "Reps" });
    await user.clear(reps);
    await user.type(reps, "10");
    await user.click(within(dialog).getByRole("button", { name: /RPE/ }));
    await user.click(screen.getByRole("option", { name: "7.5" }));
    await user.click(within(dialog).getByRole("checkbox", { name: "Warm-up set" }));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("listitem", { name: "Warm-up 1" })).toBeVisible();
    expect(screen.getByRole("listitem", { name: "Set 2" })).toBeVisible();
    expect((await activeSets())[0]).toMatchObject({
      weightG: 62_500,
      reps: 10,
      rpeX10: 75,
      kind: "warmup",
    });
  });

  it("checks the set editor's fields and can remove the set", async () => {
    await startWorkout(db, { templateId: await pushTemplate() });
    const user = userEvent.setup();
    await renderAt("/workout");
    const set1 = await screen.findByRole("listitem", { name: "Set 1" });
    await user.click(within(set1).getByRole("button", { name: /reps, set 1. Edit set/ }));
    const dialog = screen.getByRole("dialog");
    await user.clear(within(dialog).getByRole("textbox", { name: "Load (kg)" }));
    await user.clear(within(dialog).getByRole("textbox", { name: "Reps" }));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByRole("textbox", { name: "Load (kg)" })).toHaveAccessibleDescription(
      "Enter a load of 0 or more.",
    );
    expect(within(dialog).getByRole("textbox", { name: "Reps" })).toHaveAccessibleDescription(
      "Enter whole reps.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await user.click(within(set1).getByRole("button", { name: /reps, set 1. Edit set/ }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Remove set" }),
    );
    expect(await screen.findAllByRole("listitem", { name: /^Set \d$/ })).toHaveLength(2);
  });

  it("adds sets and exercises, and removes an exercise", async () => {
    await startWorkout(db);
    const user = userEvent.setup();
    await renderAt("/workout");
    await user.click(await screen.findByRole("button", { name: "Add exercise" }));
    const picker = screen.getByRole("dialog", { name: "Add exercise" });
    await user.type(within(picker).getByRole("searchbox"), "dip");
    await user.click(await within(picker).findByRole("button", { name: /^Dip/ }));
    expect(await screen.findByText("First time: no history yet.")).toBeVisible();
    expect(screen.getAllByRole("listitem", { name: /^Set/ })).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "Add set" }));
    expect(await screen.findByRole("listitem", { name: "Set 4" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Remove Dip" }));
    expect(await screen.findByText("Add the first exercise.")).toBeVisible();
  });
});

describe("finishing", () => {
  it("asks before dropping undone sets, then returns to Today", async () => {
    await startWorkout(db, { templateId: await pushTemplate() });
    const user = userEvent.setup();
    await renderAt("/workout");
    const set1 = await screen.findByRole("listitem", { name: "Set 1" });
    await user.click(within(set1).getByRole("button", { name: "Set 1 done" }));
    await within(set1).findByRole("button", { name: "Set 1 done", pressed: true });
    await user.click(screen.getByRole("button", { name: "Finish workout" }));
    expect(screen.getByText("Finish? 2 sets not marked done will be removed.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Finish workout" }));
    await user.click(firstOf(screen.getAllByRole("button", { name: "Finish workout" })));
    expect((await screen.findByText("Working sets")).nextSibling).toHaveTextContent("1");
    expect(screen.getByText("Volume").nextSibling).toHaveTextContent("0 kg");
    expect(screen.getByRole("heading", { level: 1, name: "Push" })).toBeVisible();
    expect(await getActiveWorkout(db)).toBeUndefined();
  });

  it("finishes straight away when every set is done", async () => {
    await startWorkout(db, { templateId: await pushTemplate() });
    for (const set of await activeSets()) await updateSet(db, set.id, { done: true });
    const user = userEvent.setup();
    const router = await renderAt("/workout");
    await user.click(await screen.findByRole("button", { name: "Finish workout" }));
    await vi.waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/history\//);
    });
  });

  it("warns that finishing with nothing done discards the workout", async () => {
    await startWorkout(db, { templateId: await pushTemplate() });
    const user = userEvent.setup();
    await renderAt("/workout");
    await user.click(await screen.findByRole("button", { name: "Finish workout" }));
    expect(
      screen.getByText("Nothing is marked done yet, so finishing discards this workout."),
    ).toBeVisible();
  });

  it("discards after confirming", async () => {
    await startWorkout(db);
    const user = userEvent.setup();
    await renderAt("/workout");
    await user.click(await screen.findByRole("button", { name: "Discard workout" }));
    expect(screen.getByText("Discard this workout? Its sets will be lost.")).toBeVisible();
    await user.click(firstOf(screen.getAllByRole("button", { name: "Discard workout" })));
    expect(await screen.findByRole("heading", { name: "Today" })).toBeVisible();
    expect(await getActiveWorkout(db)).toBeUndefined();
  });

  it("says when no workout is in progress", async () => {
    await renderAt("/workout");
    expect(await screen.findByText("No workout in progress.")).toBeVisible();
  });
});

describe("unit settings", () => {
  it("switches to pounds and picks a load step", async () => {
    const user = userEvent.setup();
    await renderAt("/settings");
    await user.click(await screen.findByRole("button", { name: /Unit/ }));
    await user.click(screen.getByRole("option", { name: "Pounds (lb)" }));
    const step = screen.getByRole("button", { name: /Load step/ });
    await vi.waitFor(() => {
      expect(step).toHaveTextContent("5 lb");
    });
    await user.click(step);
    await user.click(screen.getByRole("option", { name: "2.5 lb" }));
    await vi.waitFor(() => {
      expect(step).toHaveTextContent("2.5 lb");
    });
    const { getSettings } = await import("@fit/db");
    expect(await getSettings(db)).toMatchObject({ unit: "lb", loadStep: { kg: 2.5, lb: 2.5 } });
  });

  it("changes how often blood pressure is due", async () => {
    const user = userEvent.setup();
    await renderAt("/settings");
    const bp = await screen.findByRole("button", { name: /Blood pressure at home every/ });
    expect(bp).toHaveTextContent("3 days");
    await user.click(bp);
    await user.click(screen.getByRole("option", { name: "1 day" }));
    await vi.waitFor(() => {
      expect(bp).toHaveTextContent("1 day");
    });
    const { getSettings } = await import("@fit/db");
    expect((await getSettings(db)).reminderDays).toEqual({ scan: 14, tape: 14, bp: 1 });
  });
});

describe("records", () => {
  it("shows a trophy on a done set that beats earlier sessions", async () => {
    await benchHistory();
    await startWorkout(db, { templateId: await pushTemplate() });
    const user = userEvent.setup();
    await renderAt("/workout");
    const set1 = await screen.findByRole("listitem", { name: "Set 1" });
    const set2 = screen.getByRole("listitem", { name: "Set 2" });
    await user.click(within(set1).getByRole("button", { name: "Set 1 done" }));
    await within(set1).findByRole("button", { name: "Set 1 done", pressed: true });
    expect(within(set1).queryByRole("img", { name: "New record" })).toBeNull();

    await user.click(within(set2).getByRole("button", { name: "More load, set 2" }));
    await within(set2).findByRole("button", { name: /Load 102.5 kg/ });
    await user.click(within(set2).getByRole("button", { name: "Set 2 done" }));
    expect(await within(set2).findByRole("img", { name: "New record" })).toBeVisible();

    // Repeating the new best in the same workout is not a second record.
    const set3 = screen.getByRole("listitem", { name: "Set 3" });
    await user.click(within(set3).getByRole("button", { name: "More load, set 3" }));
    await within(set3).findByRole("button", { name: /Load 102.5 kg/ });
    await user.click(within(set3).getByRole("button", { name: "Set 3 done" }));
    await within(set3).findByRole("button", { name: "Set 3 done", pressed: true });
    expect(within(set3).queryByRole("img", { name: "New record" })).toBeNull();
    expect(within(set2).getByRole("img", { name: "New record" })).toBeVisible();
  });
});
