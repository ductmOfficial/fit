import {
  addExerciseToWorkout,
  builtinExerciseId,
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
const bench = builtinExerciseId("bench-press");

beforeEach(async () => {
  reloadPreferences();
  stubMatchMedia();
  db = await resetTestDb();
});

async function session(day: string, sets: [number, number][]) {
  const id = await startWorkout(db, { now: new Date(`${day}T07:00:00`) });
  await addExerciseToWorkout(db, id, bench);
  const planned = (await getWorkout(db, id))?.exercises[0]?.sets ?? [];
  for (const [i, [kg, reps]] of sets.entries()) {
    const set = planned[i];
    if (set) await updateSet(db, set.id, { weightG: kg * 1000, reps, done: true });
  }
  await finishWorkout(db, id, new Date(`${day}T08:00:00`));
}

describe("exercise progress", () => {
  it("opens from the library and explains an empty history", async () => {
    const user = userEvent.setup();
    await renderAt("/library");
    await user.click(await screen.findByRole("link", { name: "Deadlift progress" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Deadlift" })).toBeVisible();
    expect(screen.getByText(/No sessions yet/)).toBeVisible();
  });

  it("shows records, charts and sessions", async () => {
    await session("2026-11-20", [
      [100, 5],
      [100, 5],
    ]);
    await session("2026-11-24", [[110, 1]]);
    await renderAt(`/library/${bench}`);

    expect(await screen.findByRole("heading", { level: 1, name: "Bench press" })).toBeVisible();
    const records = screen.getByRole("region", { name: "Bench press" });
    expect(within(records).getByText("Sessions").nextSibling).toHaveTextContent("2");
    expect(within(records).getByText("Heaviest").nextSibling).toHaveTextContent("110 kg");
    expect(within(records).getByText("Best estimated 1RM").nextSibling).toHaveTextContent(
      "116.7 kg",
    );
    expect(within(records).getByText("Best session volume").nextSibling).toHaveTextContent(
      "1,000 kg",
    );
    expect(
      screen.getByRole("img", { name: /^Estimated 1RM per session, from Nov 20/ }),
    ).toBeVisible();
    expect(screen.getByRole("img", { name: /^Volume per session/ })).toBeVisible();

    const sessions = within(screen.getByRole("region", { name: "Sessions" })).getAllByRole("link");
    expect(sessions.map((l) => l.textContent)).toEqual([
      "24NovTue, Nov 24110 kg × 1",
      "20NovFri, Nov 20100 kg × 5, 100 kg × 5",
    ]);
  });

  it("says when the exercise no longer exists", async () => {
    await renderAt("/library/gone");
    expect(await screen.findByRole("alert")).toHaveTextContent("This exercise no longer exists.");
  });
});
