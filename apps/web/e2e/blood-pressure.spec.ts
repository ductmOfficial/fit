import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("logs a home reading and shows it in the average and the chart", async ({ page }) => {
  await page.goto("/body/bp");
  await page.getByRole("textbox", { name: "Systolic (mmHg)" }).fill("118");
  await page.getByRole("textbox", { name: "Diastolic (mmHg)" }).fill("72");
  await page.getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByText(/Home average, last 7 days: 118\/72 mmHg/)).toBeVisible();
  await expect(page.getByRole("img", { name: "Blood pressure over time" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("118/72 mmHg", { exact: true })).toBeVisible();
});
