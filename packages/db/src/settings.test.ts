import { beforeEach, describe, expect, it } from "vitest";

import type { Db } from "./client";
import { setting } from "./schema";
import { DEFAULT_SETTINGS, getSettings, saveSettings } from "./settings";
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
    expect(await getSettings(db)).toEqual({ unit: "lb", loadStep: { kg: 1.25, lb: 2.5 } });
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
});
