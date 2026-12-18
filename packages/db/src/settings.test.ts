import { beforeEach, describe, expect, it } from "vitest";

import type { Db } from "./client";
import { setting } from "./schema";
import { DEFAULT_SETTINGS, REVIEW_CONTEXT_MAX, getSettings, saveSettings } from "./settings";
import { memoryDb } from "./test-utils";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

describe("settings", () => {
  it("starts from kilograms and the usual plate jumps", async () => {
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
  });

  it("saves and overwrites values", async () => {
    await saveSettings(db, { unit: "lb" });
    await saveSettings(db, { unit: "lb", loadStep: { kg: 1.25, lb: 2.5 } });
    expect(await getSettings(db)).toEqual({
      unit: "lb",
      loadStep: { kg: 1.25, lb: 2.5 },
      reminderDays: DEFAULT_SETTINGS.reminderDays,
      reviewContext: "",
    });
    expect(await db.select().from(setting)).toHaveLength(2);
  });

  it("falls back to defaults for values it does not know", async () => {
    await db.insert(setting).values([
      { key: "unit", value: "stone" },
      { key: "loadStep", value: { kg: 3, lb: 5 } },
    ]);
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
    await db.delete(setting);
    await db.insert(setting).values({ key: "loadStep", value: "heavy" });
    expect((await getSettings(db)).loadStep).toEqual(DEFAULT_SETTINGS.loadStep);
  });

  it("keeps reminder intervals and rejects ones off the list", async () => {
    await saveSettings(db, { reminderDays: { scan: 28, tape: 14, bp: 7 } });
    expect((await getSettings(db)).reminderDays).toEqual({ scan: 28, tape: 14, bp: 7 });
    await saveSettings(db, { reminderDays: { scan: 5, tape: 14, bp: 7 } });
    expect((await getSettings(db)).reminderDays).toEqual(DEFAULT_SETTINGS.reminderDays);
    await saveSettings(db, { reminderDays: "often" as never });
    expect((await getSettings(db)).reminderDays).toEqual(DEFAULT_SETTINGS.reminderDays);
  });

  it("keeps the review background as text, cut to its limit", async () => {
    await saveSettings(db, { reviewContext: "34, lifting 3 days a week, sore left knee" });
    expect((await getSettings(db)).reviewContext).toBe("34, lifting 3 days a week, sore left knee");
    await saveSettings(db, { reviewContext: "x".repeat(REVIEW_CONTEXT_MAX + 10) });
    expect((await getSettings(db)).reviewContext).toHaveLength(REVIEW_CONTEXT_MAX);
    await saveSettings(db, { reviewContext: 42 as never });
    expect((await getSettings(db)).reviewContext).toBe("");
  });
});
