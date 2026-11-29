import { listBodyWeights, saveBodyWeight, saveSettings, type Db } from "@fit/db";
import { fireEvent, screen } from "@testing-library/react";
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

describe("body weight page", () => {
  it("starts empty with today's date and a privacy note", async () => {
    await renderAt("/body");
    expect(await screen.findByText(/No weights yet/)).toBeVisible();
    expect(screen.getByLabelText("Date")).toHaveValue(toLocalDay(new Date()));
    expect(screen.getByText(/stays on this device/)).toBeVisible();
  });

  it("logs a weight, replaces it on the same day and shows the trend", async () => {
    await saveBodyWeight(db, "2026-11-01", 74_000);
    const user = userEvent.setup();
    await renderAt("/body");
    const date = await screen.findByLabelText("Date");
    fireEvent.change(date, { target: { value: "2026-11-29" } });
    const weight = screen.getByRole("textbox", { name: "Weight (kg)" });
    await user.type(weight, "72,8");
    await user.click(screen.getByRole("button", { name: "Save weight" }));
    expect(await screen.findByText("Latest 72.8 kg on Nov 29, 2026")).toBeVisible();
    expect(screen.getByText("−1.2 kg since Nov 1, 2026")).toBeVisible();
    expect(weight).toHaveValue("");
    expect(screen.getByRole("img", { name: /^Body weight over time/ })).toBeVisible();

    await user.type(weight, "72.5");
    await user.click(screen.getByRole("button", { name: "Save weight" }));
    expect(await screen.findByText("Latest 72.5 kg on Nov 29, 2026")).toBeVisible();
    expect(await listBodyWeights(db)).toHaveLength(2);
  });

  it("checks the weight and the date", async () => {
    const user = userEvent.setup();
    await renderAt("/body");
    const weight = await screen.findByRole("textbox", { name: "Weight (kg)" });
    await user.type(weight, "7");
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "" } });
    await user.click(screen.getByRole("button", { name: "Save weight" }));
    expect(weight).toHaveAccessibleDescription("Enter a weight from 20 kg to 400 kg.");
    expect(screen.getByLabelText("Date")).toHaveAccessibleDescription("Pick a date.");
    expect(await listBodyWeights(db)).toEqual([]);
  });

  it("shows pounds and deletes an entry", async () => {
    await saveSettings(db, { unit: "lb" });
    await saveBodyWeight(db, "2026-11-28", 72_575);
    const user = userEvent.setup();
    await renderAt("/body");
    expect(await screen.findByText("Latest 160 lb on Nov 28, 2026")).toBeVisible();
    expect(screen.queryByText(/since/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Delete the weight of Nov 28, 2026" }));
    expect(await screen.findByText(/No weights yet/)).toBeVisible();
  });
});
