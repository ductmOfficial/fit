import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("shows when measurements are due and exports a calendar", async ({ page }) => {
  await page.goto("/body");
  const reminders = page.getByRole("region", { name: "Measurements due" });
  await expect(reminders.getByText("Not measured yet")).toHaveCount(3);

  await reminders.getByRole("link", { name: "Tape measurements" }).click();
  await page.getByRole("textbox", { name: "Waist (cm)" }).fill("84");
  await page.getByRole("textbox", { name: "Hips (cm)" }).fill("96");
  await page.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByRole("cell", { name: "0.88" })).toBeVisible();

  // Move inside the app: a reload right after a write can come before it reaches storage.
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Metrics" }).click();
  await expect(page.getByRole("link", { name: "Tape · Due in 14 days" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Body sections" })
    .getByRole("link", { name: "Weight" })
    .click();
  await expect(reminders.getByText("Due in 14 days")).toBeVisible();

  await nav.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: /Tape measurements every/ }).click();
  await page.getByRole("option", { name: "7 days" }).click();
  await expect(page.getByRole("button", { name: /Tape measurements every/ })).toContainText(
    "7 days",
  );
  await nav.getByRole("link", { name: "Metrics" }).click();
  await expect(page.getByRole("link", { name: "Tape · Due in 7 days" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Body sections" })
    .getByRole("link", { name: "Weight" })
    .click();
  await expect(reminders.getByText("Due in 7 days")).toBeVisible();

  const download = page.waitForEvent("download");
  await reminders.getByRole("button", { name: "Add to calendar" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("fit-reminders.ics");
  const path = await file.path();
  const ics = await readFile(path, "utf8");
  expect(ics).toContain("RRULE:FREQ=DAILY;INTERVAL=7");
  expect(ics).toContain("SUMMARY:Tape measurements");
});
