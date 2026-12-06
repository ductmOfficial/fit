import { rangeStatus, trackDomain, type DueStatus, type MassUnit } from "@fit/core";
import type { Scan } from "@fit/db";

import type { RangeRow, Tone } from "../components/metrics";
import type { MessageKey } from "../i18n/messages";
import type { Vars } from "../i18n/translate";
import { formatNumber } from "./format";
import type { Locale } from "./preferences";
import { formatField, scanField, type ScanField } from "./scan-fields";

export type T = (key: MessageKey, vars?: Vars) => string;

/** Changes in skeletal muscle under this are within a bioimpedance scale's error. */
export const SMM_NOISE_G = 1000;

/** A change with its sign: "+0.5 kg", "−1.2 kg", "±0 kg". */
export function signed(text: string, value: number): string {
  return value > 0 ? `+${text}` : value < 0 ? `−${text.replace("-", "")}` : `±${text}`;
}

/** A field's change in words; percentages change by points. */
export function changeText(
  field: ScanField,
  change: number,
  unit: MassUnit,
  locale: Locale,
  t: T,
): string {
  return field.kind === "tenths"
    ? t("metrics.points", { change: signed(formatNumber(Math.abs(change) / 10, locale), change) })
    : signed(formatField(field, Math.abs(change), unit, locale), change);
}

/** Lower is better: fat, body fat. */
export const downTone = (change: number): Tone =>
  change < 0 ? "good" : change > 0 ? "bad" : "neutral";
/** More muscle is better, but small changes are noise. */
export const muscleTone = (change: number): Tone =>
  Math.abs(change) < SMM_NOISE_G ? "neutral" : change > 0 ? "good" : "bad";

/** When a measurement is next due, in words. */
export function dueText(t: T, status: DueStatus): string {
  const { daysLeft } = status;
  if (daysLeft === null) return t("reminders.never");
  if (daysLeft < -1) return t("reminders.overdue", { days: -daysLeft });
  if (daysLeft === -1) return t("reminders.overdueOne");
  if (daysLeft === 0) return t("reminders.dueToday");
  if (daysLeft === 1) return t("reminders.dueTomorrow");
  return t("reminders.dueIn", { days: daysLeft });
}

/** Rows for the range tracks: each field with a value and a range, the earlier report as a dot. */
export function rangeRows(
  scan: Scan,
  earlier: Scan | undefined,
  keys: readonly ScanField["key"][],
  unit: MassUnit,
  locale: Locale,
  t: T,
): RangeRow[] {
  return keys.flatMap((key): RangeRow[] => {
    const value = scan[key];
    const range = scan.ranges?.[key];
    const status = rangeStatus(value, range);
    if (value === null || !range || !status) return [];
    const previous = earlier?.[key] ?? null;
    const field = scanField(key);
    const { min, max } = trackDomain(previous === null ? [value] : [value, previous], range);
    return [
      {
        key,
        label: t(field.label),
        value,
        previous,
        low: range.low,
        high: range.high,
        min,
        max,
        status,
        valueText: formatField(field, value, unit, locale),
        statusText: t(`scanDetail.status.${status}`),
      },
    ];
  });
}
