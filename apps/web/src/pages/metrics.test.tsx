import {
  createReading,
  createScan,
  emptyScanInput,
  listBodyWeights,
  listReadings,
  seedDemo,
  type Db,
} from "@fit/db";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

describe("metrics page", () => {
  it("invites the first report when there is none", async () => {
    await renderAt("/");
    expect(
      await screen.findByRole("heading", { name: "Start with your first report" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Add a report" })).toHaveAttribute(
      "href",
      "/body/scans/new",
    );
    expect(screen.queryByRole("heading", { name: "Progress to goals" })).toBeNull();
  });

  it("draws every block from the reports, readings and tape days", async () => {
    await seedDemo(db);
    await renderAt("/");
    expect(await screen.findByText(/^4 reports, /)).toBeVisible();

    // Composition: bars in words for screen readers, and the change since the first report.
    expect(screen.getByText("Lean 60.8 kg, fat 15.4 kg")).toBeInTheDocument();
    expect(screen.getByText(/: weight −1\.7 kg, fat −2\.2 kg, lean \+0\.5 kg\.$/)).toBeVisible();

    expect(screen.getByRole("heading", { name: /against the scale's ranges$/ })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Lean mass by region" })).toBeVisible();
    expect(screen.getByRole("img", { name: /^Blood pressure readings/ })).toBeVisible();
    expect(screen.getByText(/^Home average over the 30 days to /)).toBeVisible();

    // Fat is back in range, so the estimate follows the weight target.
    expect(
      screen.getByRole("progressbar", { name: "Fat mass down to the normal 15.6 kg" }),
    ).toHaveAttribute("aria-valuetext", "Reached");
    expect(
      screen.getByRole("progressbar", { name: "Weight to 72 kg, the scale's target" }),
    ).toHaveAttribute("aria-valuetext", "1.7 kg of 5.9 kg");
    expect(screen.getByText(/weight reaches the target in about 17 weeks/)).toBeVisible();

    const tape = screen.getByRole("region", { name: /^Tape, / });
    expect(within(tape).getByText("83 cm")).toBeVisible();
    expect(within(tape).getByText("0.87")).toBeVisible();
    expect(within(tape).getByText(/^Waist −3 cm since /)).toBeVisible();
  });

  it("flags values outside the scale's range and skips goals with one report", async () => {
    await createScan(
      db,
      {
        ...emptyScanInput(daysAgo(3), 80_000),
        fatMassG: 20_000,
        pbfX10: 250,
        ranges: { pbfX10: { low: 100, high: 200 } },
      },
      [],
    );
    await createReading(db, {
      measuredAt: daysAgo(1),
      systolic: 118,
      diastolic: 76,
      pulse: null,
      location: "home",
      device: null,
      minutesSinceCaffeine: null,
      arm: null,
      scanId: null,
      note: null,
    });
    await renderAt("/");
    expect(await screen.findByText(/^1 report, /)).toBeVisible();
    expect(screen.getByText("25% · High")).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Progress to goals" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Lean mass by region" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Blood pressure" })).toBeVisible();
  });

  it("lists what is due and saves today's weight and a home reading from the side column", async () => {
    const user = userEvent.setup();
    await renderAt("/");
    const side = await screen.findByRole("complementary", { name: "Next steps" });
    const due = within(side).getByRole("region", { name: "Measurements due" });
    // jsdom drops the spaces around the hidden separator; a browser reads "Tape · Not measured yet".
    expect(
      await within(due).findByRole("link", { name: /^Tape\s*·\s*Not measured yet$/ }),
    ).toHaveAttribute("href", "/body/tape");

    const weight = within(side).getByRole("form", { name: "Today's weight" });
    await user.type(within(weight).getByRole("textbox", { name: "Weight (kg)" }), "500");
    await user.click(within(weight).getByRole("button", { name: "Save" }));
    expect(within(weight).getByText(/^Enter a weight from /)).toBeVisible();
    await user.clear(within(weight).getByRole("textbox", { name: "Weight (kg)" }));
    await user.type(within(weight).getByRole("textbox", { name: "Weight (kg)" }), "68.3");
    await user.click(within(weight).getByRole("button", { name: "Save" }));
    expect(await within(weight).findByText("Saved 68.3 kg for today.")).toBeVisible();
    expect(await listBodyWeights(db)).toEqual([
      { measuredOn: toLocalDay(new Date()), weightG: 68_300 },
    ]);

    const bp = within(side).getByRole("form", { name: "Blood pressure at home, now" });
    await user.type(within(bp).getByRole("textbox", { name: "Systolic" }), "121");
    await user.click(within(bp).getByRole("button", { name: "Save reading" }));
    expect(within(bp).getByRole("textbox", { name: "Diastolic" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await user.type(within(bp).getByRole("textbox", { name: "Diastolic" }), "79");
    await user.click(within(bp).getByRole("button", { name: "Save reading" }));
    expect(await within(bp).findByText("Saved 121/79 mmHg.")).toBeVisible();
    expect(await listReadings(db)).toMatchObject([
      { systolic: 121, diastolic: 79, pulse: null, location: "home" },
    ]);
    expect(within(bp).getByRole("textbox", { name: "Systolic" })).toHaveValue("");
  });
});
