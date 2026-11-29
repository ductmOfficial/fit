import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("downloads a backup and restores it after a change", async ({ page }, testInfo) => {
  await page.goto("/library");
  await page.getByRole("button", { name: "New exercise" }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "Name" }).fill("Belt squat");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("44 exercises")).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download backup" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^fit-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const path = testInfo.outputPath("backup.json");
  await file.saveAs(path);

  // Change the data, then put the backup back.
  await page.getByRole("link", { name: "Library" }).click();
  await page.getByRole("button", { name: "Edit Belt squat" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).first().click();
  await expect(page.getByText("43 exercises")).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Backup file").setInputFiles(path);
  const safetyCopy = page.waitForEvent("download");
  await page.getByRole("button", { name: "Replace my data" }).click();
  await safetyCopy;
  await expect(page.getByText("Backup restored.")).toBeVisible();

  await page.getByRole("link", { name: "Library" }).click();
  await expect(page.getByText("44 exercises")).toBeVisible();
  await page.reload();
  await expect(page.getByText("44 exercises")).toBeVisible();
});
