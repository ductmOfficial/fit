import {
  addExerciseToWorkout,
  addSet,
  builtinExerciseId,
  createTemplate,
  finishWorkout,
  getWorkout,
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

/** A finished workout on `day` with bench press sets of [kg, reps, rpe?, warm-up?]. */
async function session(
  day: string,
  sets: [number, number, number?, boolean?][],
  templateId?: string,
) {
  const id = await startWorkout(db, { templateId, now: new Date(`${day}T07:00:00`) });
  const itemId = await addExerciseToWorkout(db, id, builtinExerciseId("bench-press"));
  let planned = (await getWorkout(db, id))?.exercises.at(-1)?.sets ?? [];
  for (let i = planned.length; i < sets.length; i++) await addSet(db, itemId);
  planned = (await getWorkout(db, id))?.exercises.at(-1)?.sets ?? [];
  for (const [index, [kg, reps, rpe, warmup]] of sets.entries()) {
    const set = planned[index];
    if (!set) throw new Error("not enough sets");
    await updateSet(db, set.id, {
      weightG: kg * 1000,
      reps,
      rpeX10: rpe === undefined ? null : rpe * 10,
      kind: warmup ? "warmup" : "working",
      done: true,
    });
  }
  await finishWorkout(db, id, new Date(`${day}T07:50:00`));
  return id;
}

describe("history", () => {
  it("says when there is nothing yet", async () => {
    await renderAt("/history");
    expect(await screen.findByText("No finished workouts yet.")).toBeVisible();
  });

  it("groups workouts by week, newest first", async () => {
    const push = await createTemplate(db, { name: "Push", items: [] });
    await session("2026-11-17", [[95, 5]]);
    await session(
      "2026-11-26",
      [
        [100, 5],
        [100, 5],
      ],
      push,
    );
    await session("2026-11-29", [
      [60, 10, undefined, true],
      [102.5, 3],
    ]);
    await renderAt("/history");

    const weeks = await screen.findAllByRole("heading", { level: 2 });
    expect(weeks.map((w) => w.textContent)).toEqual([
      "Week of Nov 23, 2026",
      "Week of Nov 16, 2026",
    ]);
    const links = screen.getAllByRole("link", { name: /exercises/ });
    // Each row starts with a date tile: the day over the month.
    expect(links.map((l) => l.textContent)).toEqual([
      "29NovSun, Nov 29 · Workout1 exercises · 1 sets · 308 kg · 50 min",
      "26NovThu, Nov 26 · Push1 exercises · 2 sets · 1,000 kg · 50 min",
      "17NovTue, Nov 17 · Workout1 exercises · 1 sets · 475 kg · 50 min",
    ]);
    const hero = screen.getByRole("region", { name: "History" });
    expect(within(hero).getByText("3 workouts since Nov 17, 2026")).toBeVisible();
    expect(within(hero).getByText("Average length").nextSibling).toHaveTextContent("50 min");
  });

  it("opens a workout with its sets and deletes it after confirming", async () => {
    await session("2026-11-29", [
      [60, 10, undefined, true],
      [102.5, 3, 8.5],
    ]);
    const user = userEvent.setup();
    await renderAt("/history");
    await user.click(await screen.findByRole("link", { name: /Sun, Nov 29/ }));

    expect(await screen.findByRole("heading", { level: 1, name: "Workout" })).toBeVisible();
    expect(screen.getByText(/^Nov 29, 2026, .+ · 50 min$/)).toBeVisible();
    expect(screen.getByText("Working sets").nextSibling).toHaveTextContent("1");
    expect(screen.getByText("Volume").nextSibling).toHaveTextContent("308 kg");
    expect(screen.getByText("Records").nextSibling).toHaveTextContent("1");
    const bench = screen.getByRole("article", { name: "Bench press" });
    const rows = within(bench)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    // Each row starts with its number.
    expect(rows).toEqual(["160 kg × 10warm-up", "2102.5 kg × 3RPE 8.5New record"]);

    await user.click(screen.getByRole("button", { name: "Delete workout" }));
    expect(screen.getByText(/Its sets leave your history/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Delete workout" }));
    const confirm = screen.getByText(/Its sets leave your history/).parentElement;
    if (!confirm) throw new Error("no confirmation");
    await user.click(within(confirm).getByRole("button", { name: "Delete workout" }));
    expect(await screen.findByText("No finished workouts yet.")).toBeVisible();
  });

  it("counts a new best once, not on every set that repeats it", async () => {
    await session("2026-11-20", [[100, 5]]);
    await session("2026-11-29", [
      [105, 5],
      [105, 5],
      [105, 4],
      [107.5, 1],
    ]);
    const user = userEvent.setup();
    await renderAt("/history");
    await user.click(await screen.findByRole("link", { name: /Sun, Nov 29/ }));

    const bench = await screen.findByRole("article", { name: "Bench press" });
    const rows = within(bench)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(rows).toEqual([
      "1105 kg × 5New record",
      "2105 kg × 5",
      "3105 kg × 4",
      "4107.5 kg × 1New record",
    ]);
    expect(screen.getByText("Records").nextSibling).toHaveTextContent("2");
  });

  it("says when a workout no longer exists", async () => {
    await renderAt("/history/gone");
    expect(await screen.findByRole("alert")).toHaveTextContent("This workout no longer exists.");
  });
});
