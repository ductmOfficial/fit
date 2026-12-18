import {
  addExerciseToWorkout,
  builtinExerciseId,
  finishWorkout,
  getSettings,
  getWorkout,
  saveBodyWeight,
  startWorkout,
  updateSet,
  type Db,
} from "@fit/db";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toLocalDay } from "../lib/day";
import { reloadPreferences } from "../lib/preferences";
import { resetTestDb } from "../test/db";
import { renderAt, stubMatchMedia } from "../test/render";

vi.mock("../db/client", async () => (await import("../test/db")).clientMock);

let db: Db;
let downloads: string[];

beforeEach(async () => {
  reloadPreferences();
  stubMatchMedia();
  db = await resetTestDb();
  downloads = [];
  // jsdom has no object URLs; the download only needs a string.
  Object.defineProperty(URL, "createObjectURL", { value: () => "blob:fit", configurable: true });
  Object.defineProperty(URL, "revokeObjectURL", { value: () => undefined, configurable: true });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** A finished squat workout `daysAgo` days before now. */
async function squat(daysAgo: number, kg: number) {
  const now = new Date(Date.now() - daysAgo * 86_400_000);
  const id = await startWorkout(db, { now });
  await addExerciseToWorkout(db, id, builtinExerciseId("back-squat"));
  const [set] = (await getWorkout(db, id))?.exercises[0]?.sets ?? [];
  if (!set) throw new Error("no set");
  await updateSet(db, set.id, { weightG: kg * 1000, reps: 5, done: true });
  await finishWorkout(db, id, new Date(now.getTime() + 45 * 60_000));
}

const summary = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Summary text" });

describe("review page", () => {
  it("is reached from the history and metrics pages", async () => {
    const user = userEvent.setup();
    await squat(2, 100);
    await renderAt("/history");
    await user.click(await screen.findByRole("link", { name: "Ask an AI to review" }));
    expect(await screen.findByRole("heading", { name: "Ask an AI to review" })).toBeVisible();
    await renderAt("/");
    expect(await screen.findByRole("link", { name: "Ask an AI to review" })).toHaveAttribute(
      "href",
      "/review",
    );
  });

  it("builds a summary for the chosen period and copies it", async () => {
    const user = userEvent.setup();
    await squat(100, 90);
    await squat(3, 100);
    await saveBodyWeight(db, toLocalDay(new Date()), 80_000);
    await renderAt("/review");
    await screen.findByRole("button", { name: "Copy summary" });
    expect(summary().value).toContain("## What I am asking");
    expect(summary().value).toContain("- Workouts: 1 (");
    expect(summary().value).toContain("1 weigh-ins: 80 kg");

    await user.click(screen.getByRole("button", { name: /Period/ }));
    await user.click(screen.getByRole("option", { name: "Last 26 weeks" }));
    expect(summary().value).toContain("last 26 weeks");
    expect(summary().value).toContain("- Workouts: 2 (");

    await user.click(screen.getByRole("button", { name: "Copy summary" }));
    expect(await screen.findByText("Copied. Paste it into your assistant.")).toBeVisible();
    expect(await navigator.clipboard.readText()).toBe(summary().value);

    await user.click(screen.getByRole("button", { name: "Download .md" }));
    expect(downloads).toEqual([expect.stringMatching(/^fit-review-\d{4}-\d{2}-\d{2}\.md$/)]);
  });

  it("asks to copy by hand when the clipboard refuses", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    await renderAt("/review");
    await user.click(await screen.findByRole("button", { name: "Copy summary" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/copy it by hand/);
  });

  it("saves goals and background and adds them to the summary", async () => {
    const user = userEvent.setup();
    await renderAt("/review");
    const card = await screen.findByRole("region", { name: "Goals and background" });
    const save = within(card).getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    expect(summary().value).toContain("(Not given.");

    const field = within(card).getByRole("textbox", { name: "Goals and background" });
    await user.type(field, "Lose fat, keep strength");
    expect(within(card).getByText("23 of 2000 characters")).toBeVisible();
    await user.click(save);
    expect(await within(card).findByText("Saved.")).toBeVisible();
    expect((await getSettings(db)).reviewContext).toBe("Lose fat, keep strength");
    expect(summary().value).toContain("## About me\n\nLose fat, keep strength\n");

    // Typing again clears the note until it is saved.
    await user.type(field, ".");
    expect(within(card).queryByText("Saved.")).not.toBeInTheDocument();
  });
});
