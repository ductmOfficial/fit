import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("shows the region comparison once two reports have regional lean mass", async ({ page }) => {
  for (const [when, trunk] of [
    ["2026-10-01T09:00", "25"],
    ["2026-10-15T09:00", "25.6"],
  ] as const) {
    await page.goto("/body/scans/new");
    await page.getByLabel("Measured at").fill(when);
    await page.getByRole("textbox", { name: "Weight (kg)", exact: true }).fill("80");
    await page
      .getByRole("group", { name: "Trunk" })
      .getByRole("textbox", { name: "Lean (kg)" })
      .fill(trunk);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /2026/ })).toBeVisible();
  }
  // A report's page leads back to the list through its breadcrumb.
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  await page.getByRole("link", { name: "By region" }).click();
  const interval = page.getByRole("region", { name: "Oct 1, 2026 → Oct 15, 2026" });
  await expect(interval.getByRole("row", { name: /Trunk/ })).toContainText("+0.6 kg");
});
