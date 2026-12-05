import { createScan, emptyScanInput, listTapeDays, saveTapeDay, type Db } from "@fit/db";
import { fireEvent, screen, within } from "@testing-library/react";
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

describe("tape measurements page", () => {
  it("opens from the Body sections and starts empty", async () => {
    const user = userEvent.setup();
    await renderAt("/body");
    await user.click(await screen.findByRole("link", { name: "Tape" }));
    expect(await screen.findByText("No measurements yet.")).toBeVisible();
  });

  it("saves a day and works out waist/hip and waist/height", async () => {
    await createScan(db, { ...emptyScanInput(new Date(2026, 9, 1), 80_000), heightMm: 1750 }, []);
    const user = userEvent.setup();
    await renderAt("/body/tape");
    fireEvent.change(await screen.findByLabelText("Date"), { target: { value: "2026-11-10" } });
    await user.type(screen.getByRole("textbox", { name: "Waist (cm)" }), "84");
    await user.type(screen.getByRole("textbox", { name: "Hips (cm)" }), "96,5");
    await user.type(screen.getByRole("textbox", { name: "Note" }), "fasted");
    await user.click(screen.getByRole("button", { name: "Save measurements" }));

    const row = await screen.findByRole("row", { name: /Nov 10, 2026/ });
    expect(row).toHaveTextContent("84");
    expect(row).toHaveTextContent("96.5");
    expect(row).toHaveTextContent("0.87");
    expect(row).toHaveTextContent("0.48");
    expect(row).toHaveTextContent("fasted");
    expect(
      screen.getByText("Waist/height uses the height of your latest report (175 cm)."),
    ).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Waist (cm)" })).toHaveValue("");
    expect(await listTapeDays(db)).toEqual([
      { measuredOn: "2026-11-10", values: { waist: 840, hip: 965 }, note: "fasted" },
    ]);
  });

  it("asks for a value, refuses impossible ones and deletes a day", async () => {
    await saveTapeDay(db, "2026-11-01", { waist: 850 }, null);
    await saveTapeDay(db, "2026-11-15", { waist: 840 }, null);
    const user = userEvent.setup();
    await renderAt("/body/tape");
    await user.click(await screen.findByRole("button", { name: "Save measurements" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter at least one measurement.");
    const chest = screen.getByRole("textbox", { name: "Chest (cm)" });
    await user.type(chest, "5");
    await user.click(screen.getByRole("button", { name: "Save measurements" }));
    expect(chest).toHaveAccessibleDescription("Use 10 to 300 cm.");

    expect(screen.getByRole("img", { name: /^Waist over time/ })).toBeVisible();
    const table = screen.getByRole("region", { name: "Measurements" });
    await user.click(
      within(table).getByRole("button", { name: "Delete the measurements of Nov 15, 2026" }),
    );
    await vi.waitFor(async () => {
      expect(await listTapeDays(db)).toHaveLength(1);
    });
  });
});
