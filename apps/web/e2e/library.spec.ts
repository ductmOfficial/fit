import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("keeps a custom exercise in the browser's database across reloads", async ({ page }) => {
  await page.goto("/library");
  await expect(page.getByText("43 exercises")).toBeVisible();
  await page.getByRole("button", { name: "New exercise" }).click();
  const dialog = page.getByRole("dialog", { name: "New exercise" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("Zercher squat");
  await dialog.getByRole("button", { name: /Muscle group/ }).click();
  await page.getByRole("option", { name: "Quads" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("44 exercises")).toBeVisible();

  await page.reload();
  await expect(page.getByText("44 exercises")).toBeVisible();
  const row = page.getByRole("listitem").filter({ has: page.getByText("Zercher squat") });
  await expect(row).toContainText("Barbell · Quads");

  await row.getByRole("button", { name: "Edit Zercher squat" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("43 exercises")).toBeVisible();
});
