import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("opens and logs a workout offline after the first visit", async ({ page, context }) => {
  await page.goto("/library");
  await expect(page.getByText("43 exercises")).toBeVisible();
  // The worker installs on the first visit and controls pages from the next load on (it waits
  // for a reload rather than claiming open pages).
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  await context.setOffline(true);
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await page.getByRole("button", { name: "Start empty workout" }).click();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByRole("dialog").getByRole("searchbox").fill("dip");
  await page.getByRole("dialog").getByRole("button", { name: /^Dip/ }).click();
  await page.getByRole("button", { name: "Set 1 done" }).click();
  await expect(page.getByRole("button", { name: "Set 1 done", pressed: true })).toBeVisible();
  await context.setOffline(false);
});
