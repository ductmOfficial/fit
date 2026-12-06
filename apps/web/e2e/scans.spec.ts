import { expect, test, type Page } from "@playwright/test";

/** The figure under a label in a page's headline figures. */
function stat(page: Page, label: string) {
  return page
    .locator("dt", { hasText: new RegExp(`^${label}$`) })
    .locator("xpath=following-sibling::dd[1]");
}

test.use({ locale: "en-US" });

test("saves a body composition report and compares it with the next", async ({ page }) => {
  for (const [when, weight, fat, version] of [
    ["2026-10-01T09:00", "82", "20", "v1"],
    ["2026-11-01T09:10", "79", "18", "v1"],
  ] as const) {
    await page.goto("/body/scans/new");
    await page.getByLabel("Measured at").fill(when);
    await page.getByRole("textbox", { name: "Device version" }).fill(version);
    await page.getByRole("textbox", { name: "Weight (kg)", exact: true }).fill(weight);
    await page.getByRole("textbox", { name: "Fat mass (kg)", exact: true }).fill(fat);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /2026/ })).toBeVisible();
  }
  await expect(page.getByRole("status")).toHaveText(/Weight −3 kg: fat −2 kg, lean −1 kg/);
  await expect(page.getByRole("note")).toHaveCount(0);

  await page.reload();
  await page.getByRole("link", { name: "Reports" }).click();
  await expect(page.getByRole("link", { name: /Nov 1, 2026/ })).toBeVisible();
  await page.getByRole("link", { name: "Weight", exact: true }).click();
  await expect(stat(page, "Latest")).toHaveText("79 kg");
});
