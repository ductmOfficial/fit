import {
  addExerciseToWorkout,
  builtinExerciseId,
  createScan,
  emptyScanInput,
  finishWorkout,
  getWorkout,
  startWorkout,
  updateSet,
  type Db,
  type SegmentInput,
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

const segments = (trunk: number, arm: number, leg: number): SegmentInput[] =>
  (
    [
      ["trunk", trunk],
      ["left_arm", arm],
      ["right_arm", arm],
      ["left_leg", leg],
      ["right_leg", leg],
    ] as const
  ).map(([region, leanG]) => ({
    region,
    leanG,
    fatG: null,
    leanImbalanceX10: null,
    fatVerified: true,
  }));

async function scanOn(date: Date, trunk: number, arm: number, leg: number) {
  return createScan(db, emptyScanInput(date, 80_000), segments(trunk, arm, leg));
}

/** A finished workout on `date` with `benchSets` done sets of bench press. */
async function benchWorkout(date: Date, benchSets: number) {
  const id = await startWorkout(db, { now: date });
  const itemId = await addExerciseToWorkout(db, id, builtinExerciseId("bench-press"));
  const sets = (await getWorkout(db, id))?.exercises.find((e) => e.id === itemId)?.sets ?? [];
  for (const set of sets.slice(0, benchSets))
    await updateSet(db, set.id, { weightG: 60_000, reps: 8, done: true });
  await finishWorkout(db, id, new Date(date.getTime() + 3_600_000));
}

describe("training by region", () => {
  it("opens from the Body sections and needs two reports with regions", async () => {
    const user = userEvent.setup();
    await renderAt("/body");
    await user.click(await screen.findByRole("link", { name: "By region" }));
    expect(
      await screen.findByText("Two reports with regional lean mass are needed to compare."),
    ).toBeVisible();
    expect(screen.getByText("No sets logged in the last 7 days.")).toBeVisible();
  });

  it("puts regional lean change next to weekly sets in each interval", async () => {
    await scanOn(new Date(2026, 9, 1, 9), 25_000, 3000, 8500);
    await benchWorkout(new Date(2026, 9, 5, 18), 3);
    await benchWorkout(new Date(2026, 9, 12, 18), 3);
    await scanOn(new Date(2026, 9, 15, 9), 25_600, 3100, 8510);
    await scanOn(new Date(2026, 10, 1, 9), 25_000, 3100, 8510);
    await renderAt("/body/regions");

    const newest = await screen.findByRole("region", { name: "Oct 15, 2026 → Nov 1, 2026" });
    expect(within(newest).getByRole("row", { name: /Trunk/ })).toHaveTextContent("−0.6 kg");
    expect(within(newest).getByText(/No training logged in this interval/)).toBeVisible();

    const older = screen.getByRole("region", { name: "Oct 1, 2026 → Oct 15, 2026" });
    expect(within(older).getByRole("row", { name: /Trunk/ })).toHaveTextContent("+0.6 kg");
    // Six bench sets over two weeks: three a week for the trunk, half that for the arms.
    expect(within(older).getByRole("row", { name: /Trunk/ })).toHaveTextContent("3");
    expect(within(older).getByRole("row", { name: /Arms/ })).toHaveTextContent("+0.2 kg");
    expect(within(older).getByRole("row", { name: /Arms/ })).toHaveTextContent("1.5");
    expect(within(older).getByRole("row", { name: /Legs/ })).toHaveTextContent("No change (+0 kg)");
    expect(screen.getByText(/within about 2%/)).toBeVisible();
  });

  it("counts the sets of the last seven days", async () => {
    await benchWorkout(new Date(Date.now() - 2 * 86_400_000), 3);
    await renderAt("/body/regions");
    // The last week's counts are the page's headline figures.
    const lastWeek = await screen.findByRole("region", { name: "Training by body region" });
    expect(within(lastWeek).getByText("Hard sets in the last 7 days")).toBeVisible();
    expect((await within(lastWeek).findByText("Trunk")).nextSibling).toHaveTextContent("3");
    expect(within(lastWeek).getByText("Arms").nextSibling).toHaveTextContent("1.5");
  });
});
