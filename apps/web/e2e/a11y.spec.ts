import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  "/",
  "/today",
  "/library",
  "/library/builtin:bench-press",
  "/templates/new",
  "/workout",
  "/history",
  "/body",
  "/body/scans",
  "/body/scans/new",
  "/body/bp",
  "/body/tape",
  "/body/regions",
  "/settings",
  "/review",
  "/no-such-page",
];

test.use({ locale: "en-US" });

for (const colorScheme of ["light", "dark"] as const) {
  for (const path of PAGES) {
    test(`${path} has no accessibility violations (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (path === "/library") await expect(page.getByText("43 exercises")).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(violations).toEqual([]);
    });
  }
}
