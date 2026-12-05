import { createReading, createScan, emptyScanInput, seedDemo, type Db } from "@fit/db";
import { screen } from "@testing-library/react";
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

    expect(screen.getByText(/^Waist 83 cm · Hips 95 cm · Chest 102 cm/)).toBeVisible();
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
});
