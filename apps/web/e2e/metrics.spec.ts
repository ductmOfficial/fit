import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("opens on the body metrics drawn from sample data", async ({ page }) => {
  await page.goto("/?demo");
  await expect(page.getByRole("heading", { level: 1, name: "Body metrics" })).toBeVisible();
  await expect(page.getByText(/^4 reports, /)).toBeVisible();
  await expect(page.getByRole("img", { name: /^Blood pressure readings/ })).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: "Fat mass down to the normal 15.6 kg" }),
  ).toHaveAttribute("aria-valuetext", "Reached");

  // Charts and bars stay inside the screen, on a phone too.
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations).toEqual([]);
  }

  // Each block opens its detail page.
  await page.getByRole("region", { name: "Blood pressure" }).getByRole("link").click();
  await expect(page).toHaveURL(/\/body\/bp$/);
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Metrics" }),
  ).toHaveAttribute("aria-current", "page");
});
