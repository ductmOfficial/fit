import {
  createReading,
  createScan,
  emptyScanInput,
  saveSettings,
  saveTapeDay,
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

beforeEach(async () => {
  reloadPreferences();
  stubMatchMedia();
  db = await resetTestDb();
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Noon, `days` days ago, in the device's time zone. */
function daysAgo(days: number): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, 12);
}

async function card() {
  await renderAt("/body");
  return within(await screen.findByRole("region", { name: "Measurements due" }));
}

describe("measurement reminders", () => {
  it("asks for a first measurement of each kind", async () => {
    const reminders = await card();
    expect(reminders.getAllByText("Not measured yet")).toHaveLength(3);
    expect(reminders.getByRole("link", { name: "Blood pressure at home" })).toHaveAttribute(
      "href",
      "/body/bp",
    );
  });

  it("counts days from the last measurement with the chosen intervals", async () => {
    await createScan(db, emptyScanInput(daysAgo(3), 70_000), []);
    await saveTapeDay(db, toLocalDay(daysAgo(20)), { waist: 870 }, null);
    await createReading(db, {
      measuredAt: daysAgo(3),
      systolic: 120,
      diastolic: 78,
      pulse: 66,
      location: "home",
      device: null,
      minutesSinceCaffeine: null,
      arm: null,
      scanId: null,
      note: null,
    });
    const reminders = await card();
    expect(reminders.getByText("Due in 11 days")).toBeVisible();
    expect(reminders.getByText("Overdue by 6 days")).toBeVisible();
    expect(reminders.getByText("Due today")).toBeVisible();
  });

  it("follows the intervals in settings", async () => {
    await createScan(db, emptyScanInput(daysAgo(1), 70_000), []);
    await saveSettings(db, { reminderDays: { scan: 2, tape: 14, bp: 3 } });
    const reminders = await card();
    expect(reminders.getByText("Due tomorrow")).toBeVisible();
  });

  it("downloads a calendar with neutral repeating events", async () => {
    let saved: Blob | undefined;
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      saved = blob as Blob;
      return "blob:reminders";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    await saveSettings(db, { reminderDays: { scan: 28, tape: 14, bp: 3 } });
    const user = userEvent.setup();
    const reminders = await card();
    await user.click(reminders.getByRole("button", { name: "Add to calendar" }));

    expect(click).toHaveBeenCalledOnce();
    if (!saved) throw new Error("no file was downloaded");
    expect(saved.type).toBe("text/calendar");
    const ics = await saved.text();
    expect(ics).toContain("SUMMARY:Body composition check");
    expect(ics).toContain("RRULE:FREQ=DAILY;INTERVAL=28");
    expect(ics).toContain("SUMMARY:Blood pressure check");
    expect(ics).toContain("RRULE:FREQ=DAILY;INTERVAL=3");
  });
});
