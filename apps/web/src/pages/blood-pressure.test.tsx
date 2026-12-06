import { createReading, listReadings, listScans, type Db, type ReadingInput } from "@fit/db";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
const reading = (patch: Partial<ReadingInput>): ReadingInput => ({
  measuredAt: daysAgo(1),
  systolic: 120,
  diastolic: 80,
  pulse: 70,
  location: "home",
  device: null,
  minutesSinceCaffeine: null,
  arm: null,
  scanId: null,
  note: null,
  ...patch,
});

describe("blood pressure page", () => {
  it("starts empty and opens from the Body sections", async () => {
    const user = userEvent.setup();
    await renderAt("/body");
    await user.click(await screen.findByRole("link", { name: "Blood pressure" }));
    expect(await screen.findByText("No readings yet.")).toBeVisible();
    expect(screen.getByText("No home readings in the last 7 days.")).toBeVisible();
  });

  it("saves a reading, remembers the place and averages home readings", async () => {
    await createReading(db, reading({ systolic: 118, diastolic: 70, measuredAt: daysAgo(2) }));
    await createReading(
      db,
      reading({ systolic: 140, diastolic: 95, location: "station", measuredAt: daysAgo(3) }),
    );
    await createReading(db, reading({ systolic: 150, diastolic: 100, measuredAt: daysAgo(20) }));
    const user = userEvent.setup();
    await renderAt("/body/bp");
    const average = await screen.findByText("Home average, 7 days");
    expect(average.nextSibling).toHaveTextContent("118/70");
    expect(average.nextSibling?.nextSibling).toHaveTextContent("1 readings");

    await user.type(screen.getByRole("textbox", { name: "Systolic (mmHg)" }), "122");
    await user.type(screen.getByRole("textbox", { name: "Diastolic (mmHg)" }), "74");
    await user.type(screen.getByRole("textbox", { name: "Pulse (bpm)" }), "64");
    await user.click(screen.getByText(/Minutes since coffee, arm, note/));
    await user.type(screen.getByRole("textbox", { name: "Minutes since coffee" }), "45");
    await user.click(screen.getByRole("button", { name: "Save reading" }));

    await waitFor(() => {
      expect(screen.getByText("Home average, 7 days").nextSibling).toHaveTextContent("120/72");
    });
    expect(screen.getByText("Latest reading").nextSibling).toHaveTextContent("122/74");
    const list = screen.getByRole("region", { name: "Readings" });
    expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent("122/74 mmHg");
    expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent(
      "64 bpm · 45 min after coffee",
    );
    expect(screen.getByRole("textbox", { name: "Systolic (mmHg)" })).toHaveValue("");
    expect(screen.getByRole("img", { name: "Blood pressure over time" })).toBeVisible();
    expect(screen.getByText(/Reference line for home readings: 135\/85 mmHg/)).toBeVisible();
    expect(localStorage.getItem("fit:bp-location")).toBe("home");
  });

  it("points at a missing or impossible value and deletes a reading", async () => {
    await createReading(db, reading({}));
    const user = userEvent.setup();
    await renderAt("/body/bp");
    const systolic = await screen.findByRole("textbox", { name: "Systolic (mmHg)" });
    await user.click(screen.getByRole("button", { name: "Save reading" }));
    expect(systolic).toHaveAccessibleDescription("Check this value.");
    await user.type(systolic, "120");
    const diastolic = screen.getByRole("textbox", { name: "Diastolic (mmHg)" });
    await user.type(diastolic, "130");
    await user.click(screen.getByRole("button", { name: "Save reading" }));
    expect(
      await screen.findByRole("textbox", { name: "Diastolic (mmHg)" }),
    ).toHaveAccessibleDescription("Check this value.");

    await user.click(screen.getByRole("button", { name: /^Delete the reading of/ }));
    expect(await screen.findByText("No readings yet.")).toBeVisible();
    expect(await listReadings(db)).toEqual([]);
  });

  it("uses the remembered place and records the arm and note", async () => {
    localStorage.setItem("fit:bp-location", "clinic");
    const user = userEvent.setup();
    await renderAt("/body/bp");
    expect(await screen.findByRole("button", { name: /Clinic.*Where/ })).toBeVisible();
    fireEvent.change(screen.getByLabelText("Measured at"), {
      target: { value: "2026-11-30T07:30" },
    });
    await user.type(screen.getByRole("textbox", { name: "Systolic (mmHg)" }), "125");
    await user.type(screen.getByRole("textbox", { name: "Diastolic (mmHg)" }), "79");
    await user.click(screen.getByText(/Minutes since coffee, arm, note/));
    await user.click(screen.getByRole("button", { name: /Arm/ }));
    await user.click(screen.getByRole("option", { name: "Left" }));
    await user.type(screen.getByRole("textbox", { name: "Note" }), "after a walk");
    await user.click(screen.getByRole("button", { name: "Save reading" }));
    await screen.findByText(/125\/79 mmHg/);
    expect((await listReadings(db))[0]).toMatchObject({
      location: "clinic",
      arm: "left",
      note: "after a walk",
      pulse: null,
    });
  });
});

describe("station reading in a report", () => {
  it("saves the station's blood pressure with the report", async () => {
    const user = userEvent.setup();
    await renderAt("/body/scans/new");
    await user.type(await screen.findByRole("textbox", { name: "Weight (kg)" }), "80");
    const station = screen.getByRole("group", { name: "Blood pressure at the station (optional)" });
    await user.type(within(station).getByRole("textbox", { name: "Systolic (mmHg)" }), "138");
    await user.type(within(station).getByRole("textbox", { name: "Diastolic (mmHg)" }), "88");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { level: 1, name: /\d{4}/ });
    const [scan] = await listScans(db);
    expect(await listReadings(db)).toMatchObject([
      { systolic: 138, diastolic: 88, location: "station", scanId: scan?.id },
    ]);
  });
});
