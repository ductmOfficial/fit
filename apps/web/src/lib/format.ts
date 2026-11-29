import { displayMass, type MassUnit } from "@fit/core";

import type { Locale } from "./preferences";

/** A load in the display unit with at most one decimal, in the locale's number format. */
export function formatLoad(grams: number, unit: MassUnit, locale: Locale): string {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
    displayMass(grams, unit),
  )} ${unit}`;
}

/** The number alone, for compact cells where the unit is shown once. */
export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
}

/** Hours and minutes of the day, in the device's time zone. */
export function formatClockTime(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(date);
}

/** Parses a load typed with a dot or a comma; `null` for an empty or unreadable field. */
export function parseDecimal(text: string): number | null {
  const normalised = text.trim().replace(",", ".");
  if (normalised === "" || normalised === ".") return null;
  const value = Number(normalised);
  return Number.isFinite(value) ? value : null;
}
