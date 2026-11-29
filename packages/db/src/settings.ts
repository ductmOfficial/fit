import { DEFAULT_LOAD_STEP, type MassUnit } from "@fit/core";

import type { DbOrTx } from "./client";
import { setting } from "./schema";

/** Training settings, stored in the database so they sync with the data (SPEC §5). */
export interface Settings {
  readonly unit: MassUnit;
  readonly loadStep: Readonly<Record<MassUnit, number>>;
}

export const DEFAULT_SETTINGS: Settings = { unit: "kg", loadStep: DEFAULT_LOAD_STEP };

/** Load steps a user can pick, per unit. */
export const LOAD_STEP_CHOICES: Readonly<Record<MassUnit, readonly number[]>> = {
  kg: [0.5, 1, 1.25, 2.5, 5],
  lb: [1, 2.5, 5, 10],
};

function readUnit(value: unknown): MassUnit | undefined {
  return value === "kg" || value === "lb" ? value : undefined;
}

function readSteps(value: unknown): Settings["loadStep"] | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { kg, lb } = value as Record<string, unknown>;
  const ok = (unit: MassUnit, step: unknown) =>
    typeof step === "number" && LOAD_STEP_CHOICES[unit].includes(step);
  return ok("kg", kg) && ok("lb", lb) ? { kg: kg as number, lb: lb as number } : undefined;
}

/** Stored settings over the defaults; unknown or broken values fall back to the default. */
export async function getSettings(db: DbOrTx): Promise<Settings> {
  const rows = await db.select().from(setting);
  const stored = new Map(rows.map((r) => [r.key, r.value]));
  return {
    unit: readUnit(stored.get("unit")) ?? DEFAULT_SETTINGS.unit,
    loadStep: readSteps(stored.get("loadStep")) ?? DEFAULT_SETTINGS.loadStep,
  };
}

export async function saveSettings(db: DbOrTx, patch: Partial<Settings>): Promise<void> {
  for (const [key, value] of Object.entries(patch)) {
    await db
      .insert(setting)
      .values({ key, value })
      .onConflictDoUpdate({ target: setting.key, set: { value, updatedAt: new Date() } });
  }
}
