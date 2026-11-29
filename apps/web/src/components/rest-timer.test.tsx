import {
  addExerciseToWorkout,
  builtinExerciseId,
  getWorkout,
  startWorkout,
  updateSet,
  type Db,
} from "@fit/db";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reloadPreferences } from "../lib/preferences";
import { resetTestDb } from "../test/db";
import { renderAt, stubMatchMedia } from "../test/render";

vi.mock("../db/client", async () => (await import("../test/db")).clientMock);

let db: Db;
const start = new Date("2026-11-29T07:00:00Z");

beforeEach(async () => {
  reloadPreferences();
  stubMatchMedia();
  db = await resetTestDb();
  // Only the clock is fake: the database and the one-second tick run for real.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(start);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "vibrate");
});

/** jsdom has no vibration API; give `navigator` one for the test. */
function stubVibrate(vibrate: () => void) {
  Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
}

/** A workout whose first set of bench press (120 s rest) was just marked done. */
async function oneSetDone() {
  const id = await startWorkout(db);
  await addExerciseToWorkout(db, id, builtinExerciseId("bench-press"), 120);
  const [set] = (await getWorkout(db, id))?.exercises[0]?.sets ?? [];
  if (!set) throw new Error("no set");
  await updateSet(db, set.id, { done: true });
}

async function timerText() {
  return (await screen.findByRole("timer")).textContent;
}

describe("rest timer", () => {
  it("shows nothing before the first set is done", async () => {
    const id = await startWorkout(db);
    await addExerciseToWorkout(db, id, builtinExerciseId("bench-press"));
    await renderAt("/workout");
    await screen.findByRole("heading", { name: "Workout" });
    expect(screen.queryByRole("region", { name: "Rest" })).toBeNull();
  });

  it("is right after the screen was locked for two minutes, then alerts once", async () => {
    const vibrate = vi.fn();
    stubVibrate(vibrate);
    await oneSetDone();
    await renderAt("/workout");
    expect(await timerText()).toBe("2:00");

    act(() => {
      vi.setSystemTime(new Date(start.getTime() + 120_000));
    });
    // The display catches up on its next one-second tick. findByText polls with real timers and
    // leaves the fake clock alone (vi.waitFor would push it on, past the moment of the alert).
    expect(
      await screen.findByText("Rest over", { selector: "[role=status]" }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole("timer")).toHaveTextContent("+0:00");
    expect(screen.getByRole("status")).toHaveTextContent("Rest over");
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it("does not alert when reopening a rest that ended long ago, and hides after a while", async () => {
    const vibrate = vi.fn();
    stubVibrate(vibrate);
    await oneSetDone();
    vi.setSystemTime(new Date(start.getTime() + 200_000));
    await renderAt("/workout");
    expect(await timerText()).toBe("+1:20");
    expect(vibrate).not.toHaveBeenCalled();

    act(() => {
      vi.setSystemTime(new Date(start.getTime() + 120_000 + 301_000));
    });
    await vi.waitFor(
      () => {
        expect(screen.queryByRole("timer")).toBeNull();
      },
      { timeout: 5000 },
    );
  });

  it("adds or takes 15 seconds and can be skipped", async () => {
    await oneSetDone();
    const user = userEvent.setup();
    await renderAt("/workout");
    expect(await timerText()).toBe("2:00");
    await user.click(screen.getByRole("button", { name: "15 seconds more rest" }));
    await user.click(screen.getByRole("button", { name: "15 seconds more rest" }));
    await user.click(screen.getByRole("button", { name: "15 seconds less rest" }));
    expect(screen.getByRole("timer")).toHaveTextContent("2:15");
    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("can be hidden once it is over", async () => {
    await oneSetDone();
    vi.setSystemTime(new Date(start.getTime() + 130_000));
    const user = userEvent.setup();
    await renderAt("/workout");
    expect(await timerText()).toBe("+0:10");
    await user.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.queryByRole("timer")).toBeNull();
  });
});
