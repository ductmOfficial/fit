import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

/** The figure under a label in a page's headline figures. */
function stat(page: Page, label: string) {
  return page
    .locator("dt", { hasText: new RegExp(`^${label}$`) })
    .locator("xpath=following-sibling::dd[1]");
}

test.use({ locale: "en-US" });

async function addExercise(page: Page, query: string, name: string) {
  await page.getByRole("button", { name: "Add exercise" }).click();
  const picker = page.getByRole("dialog", { name: "Add exercise" });
  await picker.getByRole("searchbox").fill(query);
  await picker.getByRole("button", { name: new RegExp(`^${name}`) }).click();
}

test("logs a set in one tap and a heavier set in at most three", async ({ page }) => {
  // A first session: one set of bench press at 100 kg × 5.
  await page.goto("/today");
  await page.getByRole("button", { name: "Start empty workout" }).click();
  await addExercise(page, "bench", "Bench press");
  const first = page.getByRole("listitem", { name: "Set 1" });
  await first.getByRole("button", { name: /reps, set 1. Edit set/ }).click();
  const dialog = page.getByRole("dialog", { name: "Edit set 1" });
  await dialog.getByRole("textbox", { name: "Load (kg)" }).fill("100");
  await dialog.getByRole("textbox", { name: "Reps" }).fill("5");
  await dialog.getByRole("button", { name: "Save" }).click();
  await first.getByRole("button", { name: "Set 1 done" }).click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.getByRole("button", { name: "Finish workout" }).first().click();
  await expect(stat(page, "Working sets")).toHaveText("1");
  await expect(stat(page, "Volume")).toHaveText("500 kg");
  // The workout page also links back to History; use the main navigation.
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "History" })
    .click();
  await expect(page.getByRole("link", { name: /1 exercises · 1 sets · 500 kg/ })).toBeVisible();
  await page.getByRole("link", { name: "Train", exact: true }).click();

  // The next session starts from those numbers.
  await page.getByRole("button", { name: "Start empty workout" }).click();
  await addExercise(page, "bench", "Bench press");
  await page.getByRole("button", { name: "Add set" }).click();
  await expect(page.getByText("Last time: 100 kg × 5")).toBeVisible();

  let taps = 0;
  const tap = async (target: Locator) => {
    taps += 1;
    await target.click();
  };

  // Unchanged set: one tap.
  const set1 = page.getByRole("listitem", { name: "Set 1" });
  await expect(set1.getByRole("button", { name: "Load 100 kg, set 1. Edit set" })).toBeVisible();
  await tap(set1.getByRole("button", { name: "Set 1 done" }));
  await expect(set1.getByRole("button", { name: "Set 1 done", pressed: true })).toBeVisible();
  expect(taps).toBe(1);

  // One load step up: at most three taps.
  taps = 0;
  const set2 = page.getByRole("listitem", { name: "Set 2" });
  await tap(set2.getByRole("button", { name: "More load, set 2" }));
  await expect(set2.getByRole("button", { name: "Load 102.5 kg, set 2. Edit set" })).toBeVisible();
  await tap(set2.getByRole("button", { name: "Set 2 done" }));
  await expect(set2.getByRole("button", { name: "Set 2 done", pressed: true })).toBeVisible();
  expect(taps).toBeLessThanOrEqual(3);

  // The rest timer runs after each set, and the workout and timer survive a reload.
  const rest = page.getByRole("region", { name: "Rest" });
  await expect(rest.getByRole("timer")).toHaveText(/^[12]:\d\d$/);
  await page.reload();
  await expect(page.getByRole("button", { name: "Set 2 done", pressed: true })).toBeVisible();
  await expect(rest.getByRole("timer")).toHaveText(/^[12]:\d\d$/);
  await rest.getByRole("button", { name: "Skip" }).click();
  await expect(rest).toBeHidden();
});

test("shows progress charts that pass axe in light and dark", async ({ page }) => {
  await page.goto("/today");
  for (const kg of ["100", "105"]) {
    await page.getByRole("button", { name: "Start empty workout" }).click();
    await addExercise(page, "bench", "Bench press");
    const set = page.getByRole("listitem", { name: "Set 1" });
    await set.getByRole("button", { name: /reps, set 1. Edit set/ }).click();
    const dialog = page.getByRole("dialog", { name: "Edit set 1" });
    await dialog.getByRole("textbox", { name: "Load (kg)" }).fill(kg);
    await dialog.getByRole("textbox", { name: "Reps" }).fill("5");
    await dialog.getByRole("button", { name: "Save" }).click();
    await set.getByRole("button", { name: "Set 1 done" }).click();
    await page.getByRole("button", { name: "Finish workout" }).click();
    await page.getByRole("button", { name: "Finish workout" }).first().click();
    await expect(stat(page, "Working sets")).toHaveText("1");
    await page.getByRole("link", { name: "Train", exact: true }).click();
  }
  await page.goto("/library/builtin:bench-press");
  await expect(page.getByRole("img", { name: /^Estimated 1RM per session/ })).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations).toEqual([]);
  }
});
