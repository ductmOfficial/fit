import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("records tape measurements that stay after a reload", async ({ page }) => {
  await page.goto("/body/tape");
  await page.getByRole("textbox", { name: "Waist (cm)" }).fill("84");
  await page.getByRole("textbox", { name: "Hips (cm)" }).fill("96");
  await page.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByRole("cell", { name: "0.88" })).toBeVisible();
  // The wide table scrolls inside its box; the page itself stays as wide as the screen.
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  await page.reload();
  await expect(page.getByRole("cell", { name: "0.88" })).toBeVisible();
});
