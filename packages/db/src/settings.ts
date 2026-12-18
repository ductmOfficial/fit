import {
  DEFAULT_INTERVALS,
  DEFAULT_LOAD_STEP,
  MEASUREMENTS,
  type MassUnit,
  type Measurement,
} from "@fit/core";

import type { DbOrTx } from "./client";
import { setting } from "./schema";

/** Training settings, stored in the database so they sync with the data (SPEC §5). */
export interface Settings {
  readonly unit: MassUnit;
  readonly loadStep: Readonly<Record<MassUnit, number>>;
  /** Days between measurements, for the reminders on the Body page. */
  readonly reminderDays: Readonly<Record<Measurement, number>>;
  /** Goals and background in the user's words, added to the summary they hand to a reviewer. */
  readonly reviewContext: string;
}

/** Longest background the summary carries, in characters. */
export const REVIEW_CONTEXT_MAX = 2000;

export const DEFAULT_SETTINGS: Settings = {
  unit: "kg",
  loadStep: DEFAULT_LOAD_STEP,
  reminderDays: DEFAULT_INTERVALS,
  reviewContext: "",
};

/** Reminder intervals a user can pick, in days. */
export const REMINDER_DAY_CHOICES: readonly number[] = [1, 2, 3, 4, 7, 14, 21, 28, 30, 60, 90];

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

function readReminderDays(value: unknown): Settings["reminderDays"] | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const stored = value as Record<string, unknown>;
  const ok = MEASUREMENTS.every((m) => {
    const days = stored[m];
    return typeof days === "number" && REMINDER_DAY_CHOICES.includes(days);
  });
  return ok
    ? (Object.fromEntries(MEASUREMENTS.map((m) => [m, stored[m]])) as Record<Measurement, number>)
    : undefined;
}

function readText(value: unknown): string | undefined {
  return typeof value === "string" ? value.slice(0, REVIEW_CONTEXT_MAX) : undefined;
}

/** Stored settings over the defaults; unknown or broken values fall back to the default. */
export async function getSettings(db: DbOrTx): Promise<Settings> {
  const rows = await db.select().from(setting);
  const stored = new Map(rows.map((r) => [r.key, r.value]));
  return {
    unit: readUnit(stored.get("unit")) ?? DEFAULT_SETTINGS.unit,
    loadStep: readSteps(stored.get("loadStep")) ?? DEFAULT_SETTINGS.loadStep,
    reminderDays: readReminderDays(stored.get("reminderDays")) ?? DEFAULT_SETTINGS.reminderDays,
    reviewContext: readText(stored.get("reviewContext")) ?? DEFAULT_SETTINGS.reviewContext,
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
