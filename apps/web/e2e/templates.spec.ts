import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("creates a template that stays after a reload", async ({ page }) => {
  await page.goto("/today");
  await page.getByRole("link", { name: "New template" }).click();
  await page.getByRole("textbox", { name: "Template name" }).fill("Push");
  for (const [query, name] of [
    ["bench", "Bench press"],
    ["overhead", "Overhead press"],
  ] as const) {
    await page.getByRole("button", { name: "Add exercise" }).click();
    const picker = page.getByRole("dialog", { name: "Add exercise" });
    await picker.getByRole("searchbox").fill(query);
    await picker.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  }
  const bench = page.getByRole("listitem", { name: "Bench press" });
  await bench.getByRole("textbox", { name: "Reps from" }).fill("5");
  await bench.getByRole("textbox", { name: "Reps to" }).fill("8");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await page.reload();
  const push = page.getByRole("listitem").filter({ hasText: "Push" });
  await expect(push).toContainText("Bench press · Overhead press");
});
