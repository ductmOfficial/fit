import { expect, test, type Page } from "@playwright/test";

/** The figure under a label in a page's headline figures. */
function stat(page: Page, label: string) {
  return page
    .locator("dt", { hasText: new RegExp(`^${label}$`) })
    .locator("xpath=following-sibling::dd[1]");
}

test.use({ locale: "en-US" });

async function openSync(page: Page) {
  await page.goto("/settings");
  return page.getByRole("region", { name: "Sync" });
}

test("two browsers sync through the server, end to end encrypted", async ({ browser }) => {
  // Two browsers each load the app and its database runtime.
  test.setTimeout(120_000);
  const phone = await (await browser.newContext({ locale: "en-US" })).newPage();
  const laptop = await (await browser.newContext({ locale: "en-US" })).newPage();

  // The phone has data and turns sync on.
  await phone.goto("/library");
  await phone.getByRole("button", { name: "New exercise" }).click();
  await phone.getByRole("dialog").getByRole("textbox", { name: "Name" }).fill("Belt squat");
  await phone.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(phone.getByText("44 exercises")).toBeVisible();
  let sync = await openSync(phone);
  await sync.getByRole("button", { name: "Turn on sync" }).click();
  await sync.getByRole("textbox", { name: /Signup code/ }).fill("local");
  await sync.getByRole("button", { name: "Turn on sync" }).click();
  const code = (await phone.getByLabel("Recovery code").textContent()) ?? "";
  expect(code).toMatch(/^([0-9A-Z]{4}-){6}[0-9A-Z]{2}$/);
  // Tap the label, as a person would; the React Aria input itself is visually hidden.
  await sync.getByText("I have saved this code").click();
  await expect(sync.getByRole("checkbox", { name: "I have saved this code" })).toBeChecked();
  await sync.getByRole("button", { name: "Done" }).click();
  await expect(sync.getByText(/^Last synced/)).toBeVisible();

  // The laptop joins with the code and gets the exercise.
  sync = await openSync(laptop);
  await sync.getByRole("button", { name: "Join with a recovery code" }).click();
  await sync.getByRole("textbox", { name: "Recovery code" }).fill(code);
  await sync.getByRole("button", { name: "Join with a recovery code" }).click();
  await expect(sync.getByText(/^Last synced/)).toBeVisible();
  await laptop.goto("/library");
  await expect(laptop.getByText("44 exercises")).toBeVisible();

  // A weight logged on the laptop reaches the phone.
  await laptop.goto("/body");
  await laptop.getByRole("textbox", { name: "Weight (kg)" }).fill("72.4");
  await laptop.getByRole("button", { name: "Save weight" }).click();
  await expect(stat(laptop, "Latest")).toHaveText("72.4 kg");
  await (await openSync(laptop)).getByRole("button", { name: "Sync now" }).click();
  await expect((await openSync(laptop)).getByText(/^Last synced/)).toBeVisible();

  sync = await openSync(phone);
  await sync.getByRole("button", { name: "Sync now" }).click();
  await expect(sync.getByText(/^Last synced/)).toBeVisible();
  await phone.goto("/body");
  await expect(stat(phone, "Latest")).toHaveText("72.4 kg");

  await phone.context().close();
  await laptop.context().close();
});
