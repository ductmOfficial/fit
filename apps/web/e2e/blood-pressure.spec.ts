import { expect, test, type Page } from "@playwright/test";

/** The figure under a label in a page's headline figures. */
function stat(page: Page, label: string) {
  return page
    .locator("dt", { hasText: new RegExp(`^${label}$`) })
    .locator("xpath=following-sibling::dd[1]");
}

test.use({ locale: "en-US" });

test("logs a home reading and shows it in the average and the chart", async ({ page }) => {
  await page.goto("/body/bp");
  await page.getByRole("textbox", { name: "Systolic (mmHg)" }).fill("118");
  await page.getByRole("textbox", { name: "Diastolic (mmHg)" }).fill("72");
  await page.getByRole("button", { name: "Save reading" }).click();
  await expect(stat(page, "Home average, 7 days")).toHaveText("118/72");
  await expect(page.getByRole("img", { name: "Blood pressure over time" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("118/72 mmHg", { exact: true })).toBeVisible();
});
