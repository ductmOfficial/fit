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

test("uses the width of a desktop screen", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop layout only");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?demo");
  await expect(page.getByText(/^4 reports, /)).toBeVisible();

  // The navigation is a sidebar on the left, as tall as the screen.
  const nav = await page.getByRole("navigation", { name: "Main" }).boundingBox();
  expect(nav).toMatchObject({ x: 0, width: 240, height: 900 });

  // Blocks sit side by side instead of in one column.
  const composition = await page
    .getByRole("region", { name: "Weight split into lean and fat" })
    .boundingBox();
  const ranges = await page
    .getByRole("region", { name: /against the scale's ranges$/ })
    .boundingBox();
  expect(composition && ranges && ranges.x > composition.x + composition.width).toBe(true);
  expect(composition && ranges && Math.abs(ranges.y - composition.y) < 1).toBe(true);

  // What is due and the quick entries sit in a column on the right, and stay there on scroll.
  const side = page.getByRole("complementary", { name: "Next steps" });
  const box = await side.boundingBox();
  expect(box && ranges && box.x > ranges.x + ranges.width).toBe(true);
  await expect(page.getByRole("list", { name: "Measurements due" })).toBeHidden();
  await page.mouse.wheel(0, 600);
  await expect.poll(async () => (await side.boundingBox())?.y).toBe(24);

  // A home reading saved there shows up in what is due at once.
  await side.getByRole("textbox", { name: "Systolic" }).fill("121");
  await side.getByRole("textbox", { name: "Diastolic" }).fill("79");
  await side.getByRole("button", { name: "Save reading" }).click();
  await expect(side.getByText("Saved 121/79 mmHg.")).toBeVisible();
  await expect(side.getByRole("link", { name: "Blood pressure · Due in 3 days" })).toBeVisible();
});
