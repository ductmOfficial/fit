import { GRAMS_PER_KILOGRAM, GRAMS_PER_POUND, displayMass, type MassUnit } from "@fit/core";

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

/** Volume (gram-reps) as whole kg or lb, the way lifters quote it. */
export function formatVolume(gramReps: number, unit: MassUnit, locale: Locale): string {
  const perUnit = unit === "kg" ? GRAMS_PER_KILOGRAM : GRAMS_PER_POUND;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(
    gramReps / perUnit,
  )} ${unit}`;
}

/** A date such as "Sun, 29 Nov" in the device's time zone. */
export function formatDay(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

/** A date such as "29 Nov 2026". */
export function formatDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Whole minutes between two times, never negative. */
export function minutesBetween(start: Date, end: Date): number {
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60_000));
}

/** How long ago a day was, in words: "today", "yesterday", "3 days ago". */
export function daysAgoText(date: Date, now: Date, locale: Locale): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(date)) / 86_400_000);
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-days, "day");
}
