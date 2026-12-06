import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

/**
 * The same checks as a11y.spec.ts, on pages full of sample data: charts, lists, records and
 * reports only render once there is something to show. The demo reseeds the same data on every
 * load, so a page can be opened by address; pages behind a generated id are reached by a link.
 */
type Visit = (page: Page) => Promise<void>;

const open =
  (path: string): Visit =>
  async (page) => {
    await page.goto(path);
  };

/** Opens a list and puts the pointer on its first row, so the hover colours are checked too. */
const hover =
  (path: string, row: string): Visit =>
  async (page) => {
    await page.goto(path);
    await page.locator(row).first().hover();
  };

const follow =
  (path: string, link: string): Visit =>
  async (page) => {
    await page.goto(path);
    const target = page.locator(link).first();
    const href = await target.getAttribute("href");
    await target.click();
    await expect(page).toHaveURL(href ?? "");
  };

const HISTORY_ROW = 'main a[href^="/history/"]';
const SCAN_ROW = 'main a[href^="/body/scans/"]:not([href="/body/scans/new"])';

const PAGES: Record<string, Visit> = {
  "/": open("/"),
  "/today": open("/today"),
  "/workout": async (page) => {
    await page.goto("/today");
    await page
      .getByRole("button", { name: /^Start / })
      .first()
      .click();
    await expect(page).toHaveURL(/\/workout$/);
  },
  "/history": hover("/history", HISTORY_ROW),
  "/history/:id": follow("/history", HISTORY_ROW),
  "/library": hover("/library", 'main a[href^="/library/"]'),
  "/library/:id": open("/library/builtin:bench-press"),
  "/templates/:id": follow("/today", 'main a[href^="/templates/"]:not([href="/templates/new"])'),
  "/body": open("/body"),
  "/body/scans": hover("/body/scans", SCAN_ROW),
  "/body/scans/:id": follow("/body/scans", SCAN_ROW),
  "/body/bp": open("/body/bp"),
  "/body/tape": open("/body/tape"),
  "/body/regions": open("/body/regions"),
  "/settings": open("/settings"),
};

test.use({ locale: "en-US" });

for (const colorScheme of ["light", "dark"] as const) {
  for (const [name, visit] of Object.entries(PAGES)) {
    test(`${name} with sample data has no accessibility violations (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto("/?demo");
      await expect(page.getByRole("region", { name: "Demo" })).toBeVisible();
      await visit(page);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("region", { name: "Demo" })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(violations).toEqual([]);
    });
  }
}
