import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("explores sample data in memory and leaves it untouched", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Try it with eight weeks of sample data" }).click();
  await expect(page.getByRole("region", { name: "Demo" })).toBeVisible();
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByRole("link", { name: /Push.*9 sets/ }).first()).toBeVisible();

  await page.goto("/library/builtin:bench-press");
  await expect(page.getByRole("img", { name: /^Estimated 1RM per session/ })).toBeVisible();

  // A reload keeps the demo; leaving it shows the real, empty data.
  await page.reload();
  await expect(page.getByRole("region", { name: "Demo" })).toBeVisible();
  await page.getByRole("button", { name: "Leave demo" }).click();
  await expect(page.getByRole("heading", { name: "Start with your first report" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Demo" })).toBeHidden();
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByText("No finished workouts yet.")).toBeVisible();
});
