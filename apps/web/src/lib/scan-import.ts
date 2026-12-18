import type { MassUnit } from "@fit/core";
import { BODY_REGIONS, type BodyRegion } from "@fit/db";

import { translate } from "../i18n/translate";
import type { Locale } from "./preferences";
import { REGION_MASS, SCAN_FIELDS, toFieldText, toStored, type ScanField } from "./scan-fields";

/**
 * Filling a report from a template: the app hands out a JSON template with a short brief, an AI
 * assistant (or anyone) fills it in from the station's report, and the result is pasted back. The
 * template always uses the station's units (kg, cm, %, L, kcal); the values come back as the text
 * the form's fields hold, in the reader's mass unit, for a person to check before saving.
 */
export const TEMPLATE_ID = "fit-body-scan/1";

/** The template's name for each number of a report, with the unit in the name. */
export const TEMPLATE_KEYS: Readonly<Record<ScanField["key"], string>> = {
  weightG: "weight_kg",
  heightMm: "height_cm",
  bodyScore: "body_score",
  smmG: "skeletal_muscle_kg",
  fatMassG: "body_fat_mass_kg",
  pbfX10: "body_fat_pct",
  leanMassG: "lean_mass_kg",
  bmiX10: "bmi",
  whrX100: "waist_hip_ratio",
  visceralLevel: "visceral_fat_level",
  proteinG: "protein_kg",
  proteinPctX10: "protein_pct",
  mineralG: "mineral_kg",
  waterMl: "body_water_l",
  waterPctX10: "body_water_pct",
  musclePctX10: "muscle_pct",
  smiX10: "skeletal_muscle_index_kg_m2",
  obesityPct: "obesity_pct",
  bmrKcal: "bmr_kcal",
  maintenanceKcal: "maintenance_kcal",
  targetWeightG: "target_weight_kg",
  adjustWeightG: "weight_change_kg",
  adjustMuscleG: "muscle_change_kg",
  adjustFatG: "fat_change_kg",
};

const REGION_KEYS = ["lean_kg", "fat_kg", "lean_imbalance_pct"] as const;
const BP_KEYS = ["systolic", "diastolic", "pulse"] as const;
const TEXT_KEYS = {
  device: "device",
  device_version: "version",
  location: "location",
  body_type: "bodyType",
} as const;

const LEAN = REGION_MASS;

/** What a filled template sets, as form text. Only what it gave a value for is present. */
export interface ScanImport {
  readonly when?: string;
  readonly device?: string;
  readonly version?: string;
  readonly location?: string;
  readonly bodyType?: string;
  readonly fasted?: "yes" | "no";
  readonly caffeine?: string;
  readonly values: Readonly<Partial<Record<ScanField["key"], string>>>;
  readonly ranges: Readonly<Partial<Record<ScanField["key"], { low?: string; high?: string }>>>;
  readonly segments: Readonly<
    Partial<Record<BodyRegion, { lean?: string; fat?: string; imbalance?: string }>>
  >;
  readonly bp: Readonly<Partial<Record<(typeof BP_KEYS)[number], string>>>;
  /** How many values were taken. */
  readonly filled: number;
  /** Values that were left out, by their path in the template, and why. */
  readonly skipped: readonly Skipped[];
}

export interface Skipped {
  readonly path: string;
  readonly reason: "number" | "negative" | "date" | "unknown";
}

export type ImportResult =
  | { readonly ok: true; readonly data: ScanImport }
  | { readonly ok: false; readonly error: "json" | "empty" };

/** The template with every value empty, keys in the order a station prints them. */
export function emptyTemplate(): Record<string, unknown> {
  const numbers = Object.fromEntries(SCAN_FIELDS.map((f) => [TEMPLATE_KEYS[f.key], null]));
  return {
    template: TEMPLATE_ID,
    measured_at: null,
    device: null,
    device_version: null,
    location: null,
    fasted: null,
    minutes_since_caffeine: null,
    body_type: null,
    ...numbers,
    ranges: Object.fromEntries(
      SCAN_FIELDS.filter((f) => f.ranged).map((f) => [TEMPLATE_KEYS[f.key], [null, null]]),
    ),
    regions: Object.fromEntries(
      BODY_REGIONS.map((region) => [
        region,
        Object.fromEntries(REGION_KEYS.map((key) => [key, null])),
      ]),
    ),
    station_blood_pressure: Object.fromEntries(BP_KEYS.map((key) => [key, null])),
  };
}

/**
 * The text to copy: the brief in the reader's language, what each key means in both languages
 * (station reports and the app may not share one), then the empty template.
 */
export function templateText(locale: Locale): string {
  const label = (field: ScanField) =>
    `${translate("en", field.label)} / ${translate("vi", field.label)}`;
  const guide = SCAN_FIELDS.map((f) => `- ${TEMPLATE_KEYS[f.key]}: ${label(f)}`);
  return [
    translate(locale, "scanImport.brief"),
    "",
    ...guide,
    "",
    JSON.stringify(emptyTemplate(), null, 2),
  ].join("\n");
}

/** The JSON object in pasted text: code fences and words around it are ignored. */
function findObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end < start) return null;
  try {
    const value: unknown = JSON.parse(text.slice(start, end + 1));
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** A number, or text such as "76,2" or "76.2 kg"; undefined when there is no value. */
function readNumber(value: unknown): number | null | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const match = /^\s*(-?\d+(?:[.,]\d+)?)\s*[\p{L}%²/]*\s*$/u.exec(value);
  return match?.[1] ? Number(match[1].replace(",", ".")) : null;
}

const pad = (n: string) => n.padStart(2, "0");

/**
 * `YYYY-MM-DD HH:mm` (or with a T), `DD/MM/YYYY HH:mm`, or the time first as stations print it
 * (`06:45 03/11/2026`), as a datetime-local value.
 */
function readWhen(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value !== "string") return null;
  const iso = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})/.exec(value);
  const dmy = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})[ ,]+(\d{1,2}):(\d{2})/.exec(value);
  const timeFirst = /^\s*(\d{1,2}):(\d{2})[ ,]+(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(value);
  const parts = iso
    ? { y: iso[1], m: iso[2], d: iso[3], h: iso[4], min: iso[5] }
    : dmy
      ? { y: dmy[3], m: dmy[2], d: dmy[1], h: dmy[4], min: dmy[5] }
      : timeFirst
        ? { y: timeFirst[5], m: timeFirst[4], d: timeFirst[3], h: timeFirst[1], min: timeFirst[2] }
        : null;
  if (!parts?.y || !parts.m || !parts.d || !parts.h || !parts.min) return null;
  const text = `${parts.y}-${pad(parts.m)}-${pad(parts.d)}T${pad(parts.h)}:${parts.min}`;
  const date = new Date(text);
  const valid =
    !Number.isNaN(date.getTime()) &&
    date.getMonth() + 1 === Number(parts.m) &&
    date.getDate() === Number(parts.d) &&
    Number(parts.h) < 24;
  return valid ? text : null;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Reads a filled template. Values the form cannot hold are skipped and listed, not guessed. */
export function parseScanImport(text: string, unit: MassUnit): ImportResult {
  const source = findObject(text);
  if (!source) return { ok: false, error: "json" };

  const skipped: Skipped[] = [];
  let filled = 0;
  const scalars: {
    -readonly [
      K in Exclude<keyof ScanImport, "values" | "ranges" | "segments" | "bp" | "filled" | "skipped">
    ]?: ScanImport[K];
  } = {};
  const values: Partial<Record<ScanField["key"], string>> = {};
  const ranges: Partial<Record<ScanField["key"], { low?: string; high?: string }>> = {};
  const segments: Partial<Record<BodyRegion, { lean?: string; fat?: string; imbalance?: string }>> =
    {};
  const bp: Partial<Record<(typeof BP_KEYS)[number], string>> = {};

  /** Form text for a value in the template's unit, or undefined when there is nothing to take. */
  const number = (
    path: string,
    value: unknown,
    toText: (n: number) => string,
    signed = false,
  ): string | undefined => {
    const read = readNumber(value);
    if (read === undefined) return undefined;
    if (read === null) {
      skipped.push({ path, reason: "number" });
      return undefined;
    }
    if (read < 0 && !signed) {
      skipped.push({ path, reason: "negative" });
      return undefined;
    }
    filled += 1;
    return toText(read);
  };
  const fieldText = (field: ScanField) => (n: number) =>
    toFieldText(field, toStored(field, n, "kg"), unit);
  const whole = (n: number) => String(Math.round(n));
  const tenth = (n: number) => String(Math.round(n * 10) / 10);

  const byTemplateKey = new Map(SCAN_FIELDS.map((f) => [TEMPLATE_KEYS[f.key], f]));
  for (const [key, value] of Object.entries(source)) {
    const field = byTemplateKey.get(key);
    if (field) {
      const text = number(key, value, fieldText(field), field.signed);
      if (text !== undefined) values[field.key] = text;
    } else if (key === "measured_at") {
      const when = readWhen(value);
      if (when === null) skipped.push({ path: key, reason: "date" });
      else if (when !== undefined) {
        scalars.when = when;
        filled += 1;
      }
    } else if (key in TEXT_KEYS) {
      if (typeof value === "string" && value.trim() !== "") {
        scalars[TEXT_KEYS[key as keyof typeof TEXT_KEYS]] = value.trim();
        filled += 1;
      }
    } else if (key === "fasted") {
      const yes = value === true || value === "yes";
      const no = value === false || value === "no";
      if (yes || no) {
        scalars.fasted = yes ? "yes" : "no";
        filled += 1;
      }
    } else if (key === "minutes_since_caffeine") {
      const text = number(key, value, whole);
      if (text !== undefined) scalars.caffeine = text;
    } else if (key === "ranges" && isObject(value)) {
      for (const [rangeKey, range] of Object.entries(value)) {
        const ranged = byTemplateKey.get(rangeKey);
        if (!ranged?.ranged) {
          skipped.push({ path: `ranges.${rangeKey}`, reason: "unknown" });
          continue;
        }
        const pair: readonly unknown[] = Array.isArray(range)
          ? (range as unknown[])
          : isObject(range)
            ? [range.low, range.high]
            : [];
        const [lowValue, highValue] = pair;
        const low = number(`ranges.${rangeKey}[0]`, lowValue, fieldText(ranged));
        const high = number(`ranges.${rangeKey}[1]`, highValue, fieldText(ranged));
        if (low !== undefined || high !== undefined) {
          ranges[ranged.key] = {
            ...(low !== undefined && { low }),
            ...(high !== undefined && { high }),
          };
        }
      }
    } else if (key === "regions" && isObject(value)) {
      for (const [region, parts] of Object.entries(value)) {
        if (!(BODY_REGIONS as readonly string[]).includes(region) || !isObject(parts)) {
          skipped.push({ path: `regions.${region}`, reason: "unknown" });
          continue;
        }
        const path = (part: string) => `regions.${region}.${part}`;
        const lean = number(path("lean_kg"), parts.lean_kg, fieldText(LEAN));
        const fat = number(path("fat_kg"), parts.fat_kg, fieldText(LEAN));
        const imbalance = number(path("lean_imbalance_pct"), parts.lean_imbalance_pct, tenth, true);
        if (lean !== undefined || fat !== undefined || imbalance !== undefined) {
          segments[region as BodyRegion] = {
            ...(lean !== undefined && { lean }),
            ...(fat !== undefined && { fat }),
            ...(imbalance !== undefined && { imbalance }),
          };
        }
      }
    } else if (key === "station_blood_pressure" && isObject(value)) {
      for (const part of BP_KEYS) {
        const text = number(`station_blood_pressure.${part}`, value[part], whole);
        if (text !== undefined) bp[part] = text;
      }
    } else if (key !== "template") {
      skipped.push({ path: key, reason: "unknown" });
    }
  }

  if (filled === 0) return { ok: false, error: "empty" };
  return { ok: true, data: { ...scalars, values, ranges, segments, bp, filled, skipped } };
}
