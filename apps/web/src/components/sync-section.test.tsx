import { PGlite } from "@electric-sql/pglite";
import { createExercise, listExercises, openDb, saveBodyWeight, type Db } from "@fit/db";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reloadPreferences } from "../lib/preferences";
import { createSyncApi } from "../lib/sync-api";
import { turnOnSync } from "../lib/sync-engine";
import { resetTestDb } from "../test/db";
import { renderAt, stubMatchMedia } from "../test/render";
import { TEST_SIGNUP_CODE, createTestServer } from "../test/sync-server";

vi.mock("../db/client", async () => (await import("../test/db")).clientMock);

let db: Db;
let fetcher: typeof fetch;
let downloadClick: ReturnType<typeof vi.fn<() => void>>;

beforeEach(async () => {
  reloadPreferences();
  stubMatchMedia();
  db = await resetTestDb();
  ({ fetcher } = await createTestServer());
  vi.stubGlobal("fetch", fetcher);
  Object.defineProperty(URL, "createObjectURL", { value: () => "blob:fit", configurable: true });
  Object.defineProperty(URL, "revokeObjectURL", { value: () => undefined, configurable: true });
  downloadClick = vi.fn<() => void>();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(downloadClick);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function syncRegion() {
  return screen.getByRole("region", { name: "Sync" });
}

/** Another device that turned sync on with a custom exercise; returns its recovery code. */
async function otherDevice() {
  const phone = await openDb(new PGlite());
  await createExercise(phone, { name: "Belt squat", equipment: "machine", muscleGroup: "quads" });
  return turnOnSync(phone, createSyncApi("/api", fetcher), TEST_SIGNUP_CODE);
}

describe("sync settings", () => {
  it("turns sync on and asks to save the recovery code first", async () => {
    const user = userEvent.setup();
    await renderAt("/settings");
    await user.click(
      await within(await screen.findByRole("region", { name: "Sync" })).findByRole("button", {
        name: "Turn on sync",
      }),
    );
    await user.type(screen.getByRole("textbox", { name: /Signup code/ }), TEST_SIGNUP_CODE);
    await user.click(within(syncRegion()).getByRole("button", { name: "Turn on sync" }));

    const code = await screen.findByLabelText("Recovery code");
    expect(code.textContent).toMatch(/^([0-9A-Z]{4}-){6}[0-9A-Z]{2}$/);
    const done = screen.getByRole("button", { name: "Done" });
    expect(done).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "I have saved this code" }));
    await user.click(done);
    expect(await within(syncRegion()).findByText(/^Last synced/)).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Show recovery code" }));
    expect(within(syncRegion()).getByText(code.textContent)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Hide recovery code" }));
    await user.click(screen.getByRole("button", { name: "Sync now" }));
    expect(await within(syncRegion()).findByText(/^Last synced/)).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Turn off on this device" }));
    expect(screen.getByText(/Stop syncing this device\?/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Turn off on this device" }));
    const [, confirmOff] = screen.getAllByRole("button", { name: "Turn off on this device" });
    if (!confirmOff) throw new Error("no confirmation button");
    await user.click(confirmOff);
    expect(await within(syncRegion()).findByRole("button", { name: "Turn on sync" })).toBeVisible();
  });

  it("explains a wrong signup code", async () => {
    const user = userEvent.setup();
    await renderAt("/settings");
    await user.click(await screen.findByRole("button", { name: "Turn on sync" }));
    await user.type(screen.getByRole("textbox", { name: /Signup code/ }), "guess");
    await user.click(within(syncRegion()).getByRole("button", { name: "Turn on sync" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The signup code is not right.");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Join with a recovery code" })).toBeVisible();
  });

  it("joins another device's data with its recovery code", async () => {
    const code = await otherDevice();
    const user = userEvent.setup();
    await renderAt("/settings");
    await user.click(await screen.findByRole("button", { name: "Join with a recovery code" }));
    const field = screen.getByRole("textbox", { name: "Recovery code" });
    await user.type(field, "0000");
    await user.click(
      within(syncRegion()).getByRole("button", { name: "Join with a recovery code" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("does not open any sync space");

    await user.clear(field);
    await user.type(field, code);
    await user.click(
      within(syncRegion()).getByRole("button", { name: "Join with a recovery code" }),
    );
    expect(await within(syncRegion()).findByText(/^Last synced/)).toBeVisible();
    expect((await listExercises(db)).map((e) => e.name)).toContain("Belt squat");
  });

  it("asks before replacing data this device already has", async () => {
    const code = await otherDevice();
    await saveBodyWeight(db, "2026-11-01", 80_000);
    const user = userEvent.setup();
    await renderAt("/settings");
    await user.click(await screen.findByRole("button", { name: "Join with a recovery code" }));
    await user.type(screen.getByRole("textbox", { name: "Recovery code" }), code);
    await user.click(
      within(syncRegion()).getByRole("button", { name: "Join with a recovery code" }),
    );
    expect(await screen.findByText(/This device already has data/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText(/already has data/)).toBeNull();

    await user.click(screen.getByRole("button", { name: "Join with a recovery code" }));
    // The field keeps what was typed before.
    expect(screen.getByRole("textbox", { name: "Recovery code" })).toHaveValue(code);
    await user.click(
      within(syncRegion()).getByRole("button", { name: "Join with a recovery code" }),
    );
    await user.click(await screen.findByRole("button", { name: "Replace and join" }));
    expect(await within(syncRegion()).findByText(/^Last synced/)).toBeVisible();
    expect(downloadClick).toHaveBeenCalledTimes(1);
    expect((await listExercises(db)).map((e) => e.name)).toContain("Belt squat");
  });
});
