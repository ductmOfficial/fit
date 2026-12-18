import { createScan, emptyScanInput, listBodyWeights, listScans, type Db } from "@fit/db";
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

/** A made-up earlier report: 82 kg, 20 kg fat, taken with device version v1. */
async function earlierScan() {
  return createScan(
    db,
    {
      ...emptyScanInput(new Date(2026, 9, 1, 9, 0), 82_000),
      fatMassG: 20_000,
      smmG: 33_000,
      deviceVersion: "v1",
      fasted: true,
    },
    [],
  );
}

describe("body composition reports", () => {
  it("lists nothing at first and links from the Body page", async () => {
    const user = userEvent.setup();
    await renderAt("/body");
    await user.click(await screen.findByRole("link", { name: "Reports" }));
    expect(await screen.findByText("No reports yet.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Reports" })).toHaveAttribute("aria-current", "page");
  });

  it("saves a report with ranges and regions, and its weight for the day", async () => {
    const user = userEvent.setup();
    await renderAt("/body/scans/new");
    await screen.findByRole("heading", { name: "New report" });
    fireEvent.change(screen.getByLabelText("Measured at"), {
      target: { value: "2026-11-15T09:00" },
    });
    await user.type(screen.getByRole("textbox", { name: "Device version" }), "v2");
    await user.type(screen.getByRole("textbox", { name: "Weight (kg)" }), "80.5");
    await user.type(screen.getByRole("textbox", { name: "Fat mass (kg)" }), "18");
    await user.type(screen.getByRole("textbox", { name: "Skeletal muscle (SMM) (kg)" }), "33.2");
    await user.type(screen.getByRole("textbox", { name: "Body fat (PBF) (%)" }), "22,4");
    await user.type(screen.getByRole("textbox", { name: "Suggested fat change (kg)" }), "-6");
    const trunk = screen.getByRole("group", { name: "Trunk" });
    await user.type(within(trunk).getByRole("textbox", { name: "Lean (kg)" }), "27.15");
    await user.click(screen.getByText("Device's normal ranges (optional)"));
    await user.type(screen.getByRole("textbox", { name: "Fat mass to" }), "16");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("heading", { level: 1, name: /Nov 15, 2026/ })).toBeVisible();
    const fat = screen.getByRole("row", { name: /Fat mass/ });
    expect(fat).toHaveTextContent("18 kg");
    expect(fat).toHaveTextContent("High");
    expect(fat).toHaveTextContent("Normal ≤ 16 kg");
    expect(screen.getByRole("row", { name: /Suggested fat change/ })).toHaveTextContent("-6 kg");
    const regions = screen.getByRole("region", { name: "By region" });
    expect(within(regions).getByText("Trunk")).toBeVisible();
    // Regions keep the station's two decimals.
    expect(within(regions).getByText("27.15 kg")).toBeVisible();
    expect(within(regions).getByRole("img", { name: /Body seen from the front/ })).toBeVisible();
    expect(within(regions).getByText("Lean mass per region.")).toBeVisible();
    expect(screen.getByText("Add another report to compare.")).toBeVisible();

    const [saved] = await listScans(db);
    expect(saved).toMatchObject({
      weightG: 80_500,
      pbfX10: 224,
      adjustFatG: -6000,
      ranges: { fatMassG: { high: 16_000 } },
    });
    expect(await listBodyWeights(db)).toEqual([{ measuredOn: "2026-11-15", weightG: 80_500 }]);
    expect(saved?.segments.find((seg) => seg.region === "trunk")?.leanG).toBe(27_150);

    // Editing shows them unrounded, so saving again changes nothing.
    await user.click(screen.getByRole("link", { name: "Edit" }));
    const trunkAgain = await screen.findByRole("group", { name: "Trunk" });
    expect(within(trunkAgain).getByRole("textbox", { name: "Lean (kg)" })).toHaveValue("27.15");
  });

  it("fills the form from a template filled in elsewhere, then saves after a check", async () => {
    const user = userEvent.setup();
    await renderAt("/body/scans/new");
    const panel = await screen.findByRole("region", { name: "Fill from a template" });
    await user.click(within(panel).getByRole("button", { name: "Copy template" }));
    expect(await within(panel).findByText("Template copied.")).toBeVisible();
    const copied = await navigator.clipboard.readText();
    expect(copied).toContain('"template": "fit-body-scan/1"');
    expect(copied).toContain("- body_fat_pct: Body fat (PBF) / ");

    const fill = within(panel).getByRole("button", { name: "Fill the form" });
    expect(fill).toBeDisabled();
    await user.click(within(panel).getByRole("textbox", { name: "Filled template" }));
    await user.paste("Sorry, I cannot read that file.");
    await user.click(fill);
    expect(within(panel).getByText(/No template found/)).toBeVisible();

    const answer = {
      template: "fit-body-scan/1",
      measured_at: "2026-12-10 07:15",
      location: "Station",
      fasted: true,
      weight_kg: 79.4,
      body_fat_mass_kg: "17,6",
      skeletal_muscle_kg: 33.5,
      visceral_fat_level: "high",
      ranges: { body_fat_mass_kg: [7.8, 15.6] },
      regions: { trunk: { lean_kg: 26.9, fat_kg: null, lean_imbalance_pct: null } },
      station_blood_pressure: { systolic: 118, diastolic: 76, pulse: 64 },
    };
    const pasted = within(panel).getByRole("textbox", { name: "Filled template" });
    await user.clear(pasted);
    await user.paste(`\`\`\`json\n${JSON.stringify(answer)}\n\`\`\``);
    await user.click(fill);
    expect(within(panel).getByText("Values filled: 12. Check them, then save.")).toBeVisible();
    expect(within(panel).getByText("visceral_fat_level")).toBeVisible();
    expect(within(panel).getByText(/not a number/)).toBeVisible();

    // The form holds the values for a check; nothing is saved yet.
    expect(screen.getByRole("textbox", { name: "Weight (kg)" })).toHaveValue("79.4");
    expect(screen.getByRole("textbox", { name: "Fat mass (kg)" })).toHaveValue("17.6");
    expect(screen.getByLabelText("Measured at")).toHaveValue("2026-12-10T07:15");
    expect(screen.getByRole("textbox", { name: "Fat mass to" })).toHaveValue("15.6");
    const trunk = screen.getByRole("group", { name: "Trunk" });
    expect(within(trunk).getByRole("textbox", { name: "Lean (kg)" })).toHaveValue("26.9");
    expect(screen.getByRole("textbox", { name: "Systolic (mmHg)" })).toHaveValue("118");
    expect(await listScans(db)).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("heading", { level: 1, name: /Dec 10, 2026/ })).toBeVisible();
    const [saved] = await listScans(db);
    expect(saved).toMatchObject({
      weightG: 79_400,
      fatMassG: 17_600,
      smmG: 33_500,
      visceralLevel: null,
      fasted: true,
      location: "Station",
      ranges: { fatMassG: { low: 7_800, high: 15_600 } },
    });
  });

  it("shows the template to copy by hand when the clipboard refuses", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    await renderAt("/body/scans/new");
    await user.click(await screen.findByRole("button", { name: "Copy template" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not copy/);
    const template = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Template" });
    expect(template.value).toContain('"template": "fit-body-scan/1"');
    await user.click(screen.getByRole("textbox", { name: "Filled template" }));
    await user.paste('{"weight_kg": null}');
    await user.click(screen.getByRole("button", { name: "Fill the form" }));
    expect(screen.getByText("The template has no values yet.")).toBeVisible();
  });

  it("asks for the weight and points at unreadable values", async () => {
    const user = userEvent.setup();
    await renderAt("/body/scans/new");
    const weight = await screen.findByRole("textbox", { name: "Weight (kg)" });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(weight).toHaveAccessibleDescription("Enter the weight.");
    await user.type(weight, "10");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(weight).toHaveAccessibleDescription("Check this value.");
    expect(await listScans(db)).toEqual([]);
  });

  it("compares two reports, shares fat and lean, and flags different conditions", async () => {
    await earlierScan();
    const later = await createScan(
      db,
      {
        ...emptyScanInput(new Date(2026, 10, 1, 18, 30), 79_000),
        fatMassG: 18_000,
        smmG: 32_500,
        deviceVersion: "v2",
        fasted: false,
      },
      [],
    );
    const user = userEvent.setup();
    await renderAt("/body/scans");
    expect(await screen.findByRole("img", { name: /Weight/ })).toBeVisible();
    const latestRow = screen.getByRole("link", { name: /Nov 1, 2026/ });
    expect(latestRow).toHaveTextContent("Latest");
    expect(latestRow).toHaveTextContent("Different conditions from the report before");
    await user.click(latestRow);
    expect(await screen.findByRole("heading", { level: 1, name: /Nov 1, 2026/ })).toBeVisible();

    const change = screen.getByRole("status");
    expect(change).toHaveTextContent("Weight −3 kg: fat −2 kg, lean −1 kg");
    expect(change).toHaveTextContent("67% of the change was fat.");
    const note = screen.getByRole("note");
    for (const reason of [
      "a different device version",
      "fasted for one, not the other",
      "a different time of day",
    ]) {
      expect(within(note).getByText(reason)).toBeVisible();
    }
    const compare = screen.getByRole("region", { name: "Compare with" });
    expect(within(compare).getByRole("row", { name: /Skeletal muscle/ })).toHaveTextContent(
      "−0.5 kg",
    );
    // The link to the report before names it in words as well as by its short date.
    expect(screen.getByRole("link", { name: /^Earlier report:/ })).toBeVisible();
    expect(later).toBeTypeOf("string");
  });

  it("shows a range printed on one side only with ≤ or ≥", async () => {
    const id = await createScan(
      db,
      {
        ...emptyScanInput(new Date(2026, 9, 1, 9, 0), 82_000),
        smmG: 33_000,
        visceralLevel: 7,
        ranges: { visceralLevel: { high: 9 }, smmG: { low: 30_000 } },
      },
      [],
    );
    await renderAt(`/body/scans/${id}`);
    expect(await screen.findByText("Normal ≤ 9")).toBeVisible();
    expect(screen.getByText("Normal ≥ 30 kg")).toBeVisible();
  });

  it("edits a report and deletes it after confirming", async () => {
    const id = await earlierScan();
    const user = userEvent.setup();
    await renderAt(`/body/scans/${id}`);
    await user.click(await screen.findByRole("link", { name: "Edit" }));
    const fat = await screen.findByRole("textbox", { name: "Fat mass (kg)" });
    expect(fat).toHaveValue("20");
    await user.clear(fat);
    await user.type(fat, "19.5");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("row", { name: /Fat mass/ })).toHaveTextContent("19.5 kg");

    await user.click(screen.getByRole("button", { name: "Delete report" }));
    expect(screen.getByText(/The day's body weight stays/)).toBeVisible();
    const confirm = screen.getByText(/The day's body weight stays/).parentElement;
    if (!confirm) throw new Error("no confirmation");
    await user.click(within(confirm).getByRole("button", { name: "Delete report" }));
    expect(await screen.findByText("No reports yet.")).toBeVisible();
  });

  it("says when a report no longer exists", async () => {
    await renderAt("/body/scans/gone");
    expect(await screen.findByRole("alert")).toHaveTextContent("This report no longer exists.");
    await renderAt("/body/scans/gone/edit");
    expect((await screen.findAllByRole("alert")).at(-1)).toHaveTextContent(
      "This report no longer exists.",
    );
  });
});
