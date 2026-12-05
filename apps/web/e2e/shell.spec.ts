import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("opens the exercise library from the database in the browser", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Body metrics" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Library" })
    .click();
  await expect(page).toHaveURL(/\/library$/);
  await expect(page.getByText("43 exercises")).toBeVisible();
  const benchPress = page
    .getByRole("listitem")
    .filter({ has: page.getByText("Bench press", { exact: true }) });
  await expect(benchPress).toContainText("Barbell · Chest");
});

test("finds exercises without typing diacritics", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: /Language/ }).click();
  await page.getByRole("option", { name: "Tiếng Việt" }).click();
  await page.getByRole("link", { name: "Bài tập" }).click();
  await page.getByRole("searchbox", { name: "Tìm bài tập" }).fill("day nguc");
  await expect(page.getByText("5 bài tập")).toBeVisible();
  await expect(page.getByRole("listitem").first()).toContainText("Đẩy ngực");
});

test("keeps language and theme after a reload, applied before the first paint", async ({
  page,
}) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: /Language/ }).click();
  await page.getByRole("option", { name: "Tiếng Việt" }).click();
  await page.getByRole("button", { name: /Giao diện/ }).click();
  await page.getByRole("option", { name: "Tối" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  // Read the attributes the inline script set, before the app renders.
  await page.route("**/assets/index-*.js", (route) => route.abort());
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await page.unroute("**/assets/index-*.js");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Cài đặt" })).toBeVisible();
  await expect(page).toHaveTitle("fit · Nhật ký tập tạ");
});

test("starts in Vietnamese when the browser prefers it", async ({ browser }) => {
  const context = await browser.newContext({ locale: "vi-VN" });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Chỉ số cơ thể" })).toBeVisible();
  await context.close();
});

test("shows a not-found page for unknown paths", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Back to your metrics" }).click();
  await expect(page.getByRole("heading", { name: "Body metrics" })).toBeVisible();
});
