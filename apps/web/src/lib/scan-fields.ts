import { fromGrams, toGrams, type MassUnit } from "@fit/core";

import type { Locale } from "./preferences";
import type { ScanInput } from "@fit/db";

import type { MessageKey } from "../i18n/messages";

type NumericKey = {
  [K in keyof ScanInput]: ScanInput[K] extends number | null ? K : never;
}[keyof ScanInput];

/** How a stored integer turns into the number people read and type. */
export type FieldKind = "mass" | "tenths" | "hundredths" | "whole" | "volume" | "length";

export interface ScanField {
  readonly key: Exclude<NumericKey, "minutesSinceCaffeine">;
  readonly label: MessageKey;
  readonly kind: FieldKind;
  /** Unit after the number, other than the mass unit, which follows the settings. */
  readonly unit?: string;
  readonly decimals: number;
  readonly group: "basic" | "composition" | "energy" | "goal";
  /** The device prints a normal range for it. */
  readonly ranged?: boolean;
  /** Can be negative (the device's suggested adjustments). */
  readonly signed?: boolean;
}

/** Every number of a report, in the order a station prints them. */
export const SCAN_FIELDS: readonly ScanField[] = [
  { key: "weightG", label: "scan.weight", kind: "mass", decimals: 1, group: "basic" },
  {
    key: "heightMm",
    label: "scan.height",
    kind: "length",
    unit: "cm",
    decimals: 1,
    group: "basic",
  },
  { key: "bodyScore", label: "scan.bodyScore", kind: "whole", decimals: 0, group: "basic" },
  { key: "smmG", label: "scan.smm", kind: "mass", decimals: 1, group: "composition", ranged: true },
  {
    key: "fatMassG",
    label: "scan.fatMass",
    kind: "mass",
    decimals: 1,
    group: "composition",
    ranged: true,
  },
  {
    key: "pbfX10",
    label: "scan.pbf",
    kind: "tenths",
    unit: "%",
    decimals: 1,
    group: "composition",
    ranged: true,
  },
  {
    key: "leanMassG",
    label: "scan.leanMass",
    kind: "mass",
    decimals: 1,
    group: "composition",
    ranged: true,
  },
  {
    key: "bmiX10",
    label: "scan.bmi",
    kind: "tenths",
    decimals: 1,
    group: "composition",
    ranged: true,
  },
  {
    key: "whrX100",
    label: "scan.whr",
    kind: "hundredths",
    decimals: 2,
    group: "composition",
    ranged: true,
  },
  {
    key: "visceralLevel",
    label: "scan.visceral",
    kind: "whole",
    decimals: 0,
    group: "composition",
    ranged: true,
  },
  {
    key: "proteinG",
    label: "scan.protein",
    kind: "mass",
    decimals: 1,
    group: "composition",
    ranged: true,
  },
  {
    key: "proteinPctX10",
    label: "scan.proteinPct",
    kind: "tenths",
    unit: "%",
    decimals: 1,
    group: "composition",
    ranged: true,
  },
  {
    key: "mineralG",
    label: "scan.mineral",
    kind: "mass",
    decimals: 2,
    group: "composition",
    ranged: true,
  },
  {
    key: "waterMl",
    label: "scan.water",
    kind: "volume",
    unit: "L",
    decimals: 1,
    group: "composition",
    ranged: true,
  },
  {
    key: "waterPctX10",
    label: "scan.waterPct",
    kind: "tenths",
    unit: "%",
    decimals: 1,
    group: "composition",
    ranged: true,
  },
  {
    key: "musclePctX10",
    label: "scan.musclePct",
    kind: "tenths",
    unit: "%",
    decimals: 1,
    group: "composition",
    ranged: true,
  },
  {
    key: "smiX10",
    label: "scan.smi",
    kind: "tenths",
    unit: "kg/m²",
    decimals: 1,
    group: "composition",
    ranged: true,
  },
  {
    key: "obesityPct",
    label: "scan.obesity",
    kind: "whole",
    unit: "%",
    decimals: 0,
    group: "composition",
  },
  {
    key: "bmrKcal",
    label: "scan.bmr",
    kind: "whole",
    unit: "kcal",
    decimals: 0,
    group: "energy",
    ranged: true,
  },
  {
    key: "maintenanceKcal",
    label: "scan.maintenance",
    kind: "whole",
    unit: "kcal",
    decimals: 0,
    group: "energy",
  },
  { key: "targetWeightG", label: "scan.targetWeight", kind: "mass", decimals: 1, group: "goal" },
  {
    key: "adjustWeightG",
    label: "scan.adjustWeight",
    kind: "mass",
    decimals: 1,
    group: "goal",
    signed: true,
  },
  {
    key: "adjustMuscleG",
    label: "scan.adjustMuscle",
    kind: "mass",
    decimals: 1,
    group: "goal",
    signed: true,
  },
  {
    key: "adjustFatG",
    label: "scan.adjustFat",
    kind: "mass",
    decimals: 1,
    group: "goal",
    signed: true,
  },
];

const FACTORS: Record<Exclude<FieldKind, "mass">, number> = {
  tenths: 10,
  hundredths: 100,
  whole: 1,
  volume: 1000,
  length: 10,
};

/** The stored integer as the number to show. */
export function toDisplay(field: ScanField, stored: number, unit: MassUnit): number {
  if (field.kind === "mass") return Math.sign(stored) * fromGrams(Math.abs(stored), unit);
  return stored / FACTORS[field.kind];
}

/** A typed number as the integer to store. */
export function toStored(field: ScanField, typed: number, unit: MassUnit): number {
  if (field.kind === "mass") return Math.sign(typed) * toGrams(Math.abs(typed), unit);
  return Math.round(typed * FACTORS[field.kind]);
}

/** A stored value as the plain text a form field holds, or "" when there is none. */
export function toFieldText(
  field: ScanField,
  stored: number | null | undefined,
  unit: MassUnit,
): string {
  if (stored === null || stored === undefined) return "";
  return String(Number(toDisplay(field, stored, unit).toFixed(field.decimals)));
}

/** The unit after the number. */
export function unitOf(field: ScanField, unit: MassUnit): string {
  return field.kind === "mass" ? unit : (field.unit ?? "");
}

/** The field definition for a key. */
export function scanField(key: ScanField["key"]): ScanField {
  const field = SCAN_FIELDS.find((f) => f.key === key);
  if (!field) throw new Error(`unknown scan field ${key}`);
  return field;
}

/** A stored value as a number in the reader's locale, without its unit. */
export function formatFieldNumber(
  field: ScanField,
  stored: number,
  unit: MassUnit,
  locale: Locale,
  decimals = field.decimals,
  /** Keep trailing zeros, so numbers in a column line up. */
  fixed = decimals === 2,
): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: decimals,
    minimumFractionDigits: fixed ? decimals : 0,
  }).format(toDisplay(field, stored, unit));
}

/** A stored value as text with its unit, for example "70.5 kg" or "24.1%". */
export function formatField(
  field: ScanField,
  stored: number,
  unit: MassUnit,
  locale: Locale,
  decimals = field.decimals,
): string {
  const value = formatFieldNumber(field, stored, unit, locale, decimals);
  const suffix = unitOf(field, unit);
  return suffix === "%" ? `${value}%` : suffix ? `${value} ${suffix}` : value;
}

/** Lean or fat mass of one body region: stations print it to 0.01 kg, so left and right compare. */
export const REGION_MASS: ScanField = { ...scanField("leanMassG"), decimals: 2 };
