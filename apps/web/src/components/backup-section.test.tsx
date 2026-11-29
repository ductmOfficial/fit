import { PGlite } from "@electric-sql/pglite";
import {
  createExercise,
  exportBackup,
  listExercises,
  openDb,
  saveBodyWeight,
  type Db,
} from "@fit/db";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formatDate } from "../lib/format";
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function jsonFile(value: unknown, name = "fit-backup.json") {
  return new File([JSON.stringify(value)], name, { type: "application/json" });
}

describe("backup section", () => {
  it("downloads a backup named by date only", async () => {
    const user = userEvent.setup();
    await renderAt("/settings");
    await user.click(await screen.findByRole("button", { name: "Download backup" }));
    expect(await screen.findByText("Backup downloaded.")).toBeVisible();
    expect(downloads).toEqual([expect.stringMatching(/^fit-backup-\d{4}-\d{2}-\d{2}\.json$/)]);
  });

  it("restores a backup after confirming, saving the current data first", async () => {
    const other = await openDb(new PGlite());
    await createExercise(other, { name: "Belt squat", equipment: "machine", muscleGroup: "quads" });
    await saveBodyWeight(other, "2026-11-28", 72_400);
    const backup = await exportBackup(other, new Date("2026-11-28T10:00:00Z"));

    const user = userEvent.setup();
    await renderAt("/settings");
    await user.upload(await screen.findByLabelText("Backup file"), jsonFile(backup));
    // The date is shown in the device's time zone.
    const day = formatDate(new Date(backup.exportedAt), "en");
    expect(
      await screen.findByText(
        `Replace all data with the backup from ${day}? A copy of the current data downloads first.`,
      ),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText(/Replace all data/)).toBeNull();

    await user.upload(screen.getByLabelText("Backup file"), jsonFile(backup));
    await user.click(await screen.findByRole("button", { name: "Replace my data" }));
    expect(await screen.findByText("Backup restored.")).toBeVisible();
    expect(downloads).toHaveLength(1);
    expect((await listExercises(db)).map((e) => e.name)).toContain("Belt squat");
  });

  it("explains files it cannot use and changes nothing", async () => {
    const user = userEvent.setup();
    await renderAt("/settings");
    const input = await screen.findByLabelText("Backup file");
    await user.upload(input, new File(["not json"], "notes.json", { type: "application/json" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This file is not a fit backup.");
    await user.upload(input, jsonFile({ app: "fit", version: 99 }));
    expect(await screen.findByRole("alert")).toHaveTextContent("newer version of fit");

    const backup = await exportBackup(db);
    backup.data.exercise.push({ ...backup.data.exercise[0], id: "bad", name: "" });
    await user.upload(input, jsonFile(backup));
    await user.click(await screen.findByRole("button", { name: "Replace my data" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nothing was changed.");
    expect(await listExercises(db)).toHaveLength(43);
  });
});
