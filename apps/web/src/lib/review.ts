import {
  GRAMS_PER_KILOGRAM,
  GRAMS_PER_POUND,
  averageReadings,
  estimateOneRepMax,
  rangeStatus,
  totalVolume,
  type MassUnit,
} from "@fit/core";
import {
  BODY_REGIONS,
  TAPE_KINDS,
  type BloodPressure,
  type BodyWeightEntry,
  type FinishedSet,
  type FinishedWorkout,
  type MuscleGroup,
  type Scan,
  type TapeDay,
  type Template,
} from "@fit/db";

import type { T } from "./body-format";
import { fromLocalDay, toLocalDay } from "./day";
import { exerciseName } from "./exercise";
import { formatLoad, formatNumber, formatVolume, minutesBetween } from "./format";
import type { Locale } from "./preferences";
import { REGION_MASS, SCAN_FIELDS, formatField, scanField } from "./scan-fields";
import { startOfWeek } from "./week";

/** Weeks a summary can cover; `null` covers everything recorded. */
export const REVIEW_PERIODS = [4, 12, 26, null] as const;
export type ReviewPeriod = (typeof REVIEW_PERIODS)[number];

export interface ReviewInput {
  readonly now: Date;
  readonly weeks: ReviewPeriod;
  readonly unit: MassUnit;
  readonly locale: Locale;
  /** Goals and background in the user's words. */
  readonly context: string;
  readonly workouts: readonly FinishedWorkout[];
  readonly templates: readonly Template[];
  readonly bodyWeights: readonly BodyWeightEntry[];
  readonly scans: readonly Scan[];
  readonly readings: readonly BloodPressure[];
  readonly tapeDays: readonly TapeDay[];
}

const DAY_MS = 86_400_000;
/** Weekly rows a summary lists at most; older weeks still count in the totals. */
const MAX_WEEK_ROWS = 26;
/** Workouts listed set by set. */
const RECENT_WORKOUTS = 3;
/** Blood pressure readings listed one by one. */
const RECENT_READINGS = 5;
/** Composition fields in the report table, besides the date and conditions. */
const SCAN_COLUMNS = [
  "weightG",
  "smmG",
  "fatMassG",
  "pbfX10",
  "leanMassG",
  "visceralLevel",
] as const;

/** Midnight on the Monday that starts the first week the summary covers, or `null` for all. */
export function reviewStart(now: Date, weeks: ReviewPeriod): Date | null {
  if (weeks === null) return null;
  const start = startOfWeek(now);
  start.setDate(start.getDate() - (weeks - 1) * 7);
  return start;
}

/** Mondays from the week of `from` to the week of `to`, oldest first. */
function weekStarts(from: Date, to: Date): Date[] {
  const weeks: Date[] = [];
  for (let week = startOfWeek(from); week <= to; week = new Date(week)) {
    weeks.push(week);
    week = new Date(week);
    week.setDate(week.getDate() + 7);
  }
  return weeks;
}

/** Hours and minutes on a 24-hour clock, like the dates, the same in every language. */
function clock(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function table(head: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (cells: readonly string[]) =>
    `| ${cells.map((c) => c.replaceAll("|", "/")).join(" | ")} |`;
  return [line(head), line(head.map(() => "---")), ...rows.map(line)].join("\n");
}

/** Grams as a plain number in the display unit, keeping the sign. */
function inUnit(grams: number, unit: MassUnit): number {
  return grams / (unit === "kg" ? GRAMS_PER_KILOGRAM : GRAMS_PER_POUND);
}

function signedNumber(value: number, locale: Locale, digits = 1, fixed = false): string {
  const text = new Intl.NumberFormat(locale, {
    maximumFractionDigits: digits,
    minimumFractionDigits: fixed ? digits : 0,
    signDisplay: "exceptZero",
  }).format(value);
  return text.replace("-", "−");
}

/** The working set with the best estimated one-rep max, else the heaviest. */
function bestSet(sets: readonly FinishedSet[]): FinishedSet | undefined {
  const working = sets.filter((s) => s.kind === "working" && s.reps > 0);
  const score = (s: FinishedSet) => estimateOneRepMax(s.weightG, s.reps) ?? s.weightG;
  return working.reduce<FinishedSet | undefined>(
    (best, s) => (best === undefined || score(s) > score(best) ? s : best),
    undefined,
  );
}

function setText(set: FinishedSet, input: ReviewInput, t: T): string {
  const load =
    set.weightG === 0 ? t("review.bodyweight") : formatLoad(set.weightG, input.unit, input.locale);
  const rpe = set.rpeX10 === null ? "" : ` @${formatNumber(set.rpeX10 / 10, input.locale)}`;
  const warmup = set.kind === "warmup" ? ` (${t("review.warmup")})` : "";
  return `${load} × ${String(set.reps)}${rpe}${warmup}`;
}

function oneRepMaxText(set: FinishedSet | undefined, input: ReviewInput): string {
  const estimate = set && estimateOneRepMax(set.weightG, set.reps);
  return estimate ? formatLoad(estimate, input.unit, input.locale) : "—";
}

function trainingSection(input: ReviewInput, start: Date, t: T): string {
  const { locale, unit, now } = input;
  const workouts = input.workouts.filter((w) => w.startedAt >= start && w.startedAt <= now);
  const lines = [`## ${t("review.training")}`];
  if (workouts.length === 0) {
    lines.push(t("review.none"));
    return lines.join("\n\n");
  }
  // Weeks before the first workout ever logged were not tracked, so they are not idle weeks.
  const firstEver = input.workouts[0]?.startedAt ?? start;
  const weeks = weekStarts(firstEver > start ? firstEver : start, now);
  const minutes = workouts.map((w) => minutesBetween(w.startedAt, w.endedAt));
  const idleWeeks = weeks.filter(
    (week) => !workouts.some((w) => startOfWeek(w.startedAt).getTime() === week.getTime()),
  ).length;
  lines.push(
    [
      `- ${t("review.sessions", {
        count: workouts.length,
        perWeek: formatNumber(workouts.length / weeks.length, locale),
      })}`,
      `- ${t("review.idleWeeks", { count: idleWeeks, weeks: weeks.length })}`,
      `- ${t("review.duration", {
        minutes: Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length),
      })}`,
    ].join("\n"),
  );

  // Week by week.
  const weekRows = weeks.slice(-MAX_WEEK_ROWS).map((week) => {
    const mine = workouts.filter((w) => startOfWeek(w.startedAt).getTime() === week.getTime());
    const sets = mine.flatMap((w) => w.exercises.flatMap((e) => e.sets));
    return [
      toLocalDay(week),
      String(mine.length),
      String(sets.filter((s) => s.kind === "working").length),
      formatVolume(totalVolume(sets), unit, locale),
    ];
  });
  lines.push(
    `### ${t("review.byWeek")}`,
    table(
      [t("review.week"), t("review.sessionsColumn"), t("review.workingSets"), t("review.volume")],
      weekRows,
    ),
  );

  // Working sets per muscle group.
  const groups = new Map<MuscleGroup, number>();
  for (const e of workouts.flatMap((w) => w.exercises)) {
    const working = e.sets.filter((s) => s.kind === "working").length;
    groups.set(e.muscleGroup, (groups.get(e.muscleGroup) ?? 0) + working);
  }
  lines.push(
    `### ${t("review.byMuscle")}`,
    [...groups.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(
        ([group, sets]) =>
          `- ${t(`muscle.${group}`)}: ${formatNumber(sets / weeks.length, locale)}`,
      )
      .join("\n"),
  );

  // Exercise by exercise: first and latest best set in the period, and the best ever.
  const byExercise = new Map<
    string,
    { name: string; sessions: { at: Date; best?: FinishedSet }[] }
  >();
  for (const w of workouts) {
    for (const e of w.exercises) {
      const entry = byExercise.get(e.exerciseId) ?? { name: exerciseName(e, locale), sessions: [] };
      entry.sessions.push({ at: w.startedAt, best: bestSet(e.sets) });
      byExercise.set(e.exerciseId, entry);
    }
  }
  const everBest = (exerciseId: string) =>
    bestSet(
      input.workouts
        .filter((w) => w.startedAt <= now)
        .flatMap((w) =>
          w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets),
        ),
    );
  const exerciseRows = [...byExercise.entries()]
    .sort(
      (a, b) => b[1].sessions.length - a[1].sessions.length || a[1].name.localeCompare(b[1].name),
    )
    .map(([id, { name, sessions }]) => {
      const first = sessions[0]?.best;
      const last = sessions.at(-1)?.best;
      const best = everBest(id);
      return [
        name,
        String(sessions.length),
        first ? setText(first, input, t) : "—",
        last ? setText(last, input, t) : "—",
        `${oneRepMaxText(first, input)} → ${oneRepMaxText(last, input)}`,
        best ? setText(best, input, t) : "—",
      ];
    });
  lines.push(
    `### ${t("review.exercises")}`,
    t("review.exercisesNote"),
    table(
      [
        t("review.exercise"),
        t("review.sessionsColumn"),
        t("review.firstBest"),
        t("review.lastBest"),
        t("review.oneRepMax"),
        t("review.everBest"),
      ],
      exerciseRows,
    ),
  );

  // The latest workouts set by set.
  lines.push(
    `### ${t("review.recent")}`,
    workouts
      .slice(-RECENT_WORKOUTS)
      .reverse()
      .map((w) => {
        const head = `- ${toLocalDay(w.startedAt)}${w.templateName ? ` · ${w.templateName}` : ""} · ${t(
          "review.minutes",
          { minutes: minutesBetween(w.startedAt, w.endedAt) },
        )}`;
        const body = w.exercises.map(
          (e) =>
            `  - ${exerciseName(e, locale)}: ${e.sets.map((s) => setText(s, input, t)).join(", ")}`,
        );
        return [head, ...body].join("\n");
      })
      .join("\n"),
  );
  return lines.join("\n\n");
}

function templatesSection(input: ReviewInput, t: T): string {
  const lines = [`## ${t("review.templates")}`];
  if (input.templates.length === 0) {
    lines.push(t("review.none"));
    return lines.join("\n\n");
  }
  lines.push(
    input.templates
      .map((template) => {
        const items = template.items.map((item) => {
          const reps =
            item.repsMin === null
              ? ""
              : item.repsMax === null || item.repsMax === item.repsMin
                ? ` × ${String(item.repsMin)}`
                : ` × ${String(item.repsMin)}–${String(item.repsMax)}`;
          return `  - ${exerciseName(item.exercise, input.locale)}: ${String(item.targetSets)}${reps}, ${t(
            "review.rest",
            { seconds: item.restS },
          )}`;
        });
        const notes = template.notes ? [`  - ${t("review.notes")}: ${template.notes}`] : [];
        return [`- ${template.name}`, ...items, ...notes].join("\n");
      })
      .join("\n"),
  );
  return lines.join("\n\n");
}

function weightSection(input: ReviewInput, start: Date, t: T): string {
  const { locale, unit, now } = input;
  const entries = input.bodyWeights
    .map((e) => ({ at: fromLocalDay(e.measuredOn), weightG: e.weightG }))
    .filter((e) => e.at >= start && e.at <= now)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const lines = [`## ${t("review.weight")}`];
  const first = entries[0];
  const last = entries.at(-1);
  if (!first || !last) {
    lines.push(t("review.none"));
    return lines.join("\n\n");
  }
  const days = Math.max(1, (last.at.getTime() - first.at.getTime()) / DAY_MS);
  const change = last.weightG - first.weightG;
  const all = entries.map((e) => e.weightG);
  lines.push(
    [
      `- ${t("review.weightRange", {
        count: entries.length,
        first: formatLoad(first.weightG, unit, locale),
        firstDate: toLocalDay(first.at),
        last: formatLoad(last.weightG, unit, locale),
        lastDate: toLocalDay(last.at),
      })}`,
      `- ${t("review.weightChange", {
        change: `${signedNumber(inUnit(change, unit), locale)} ${unit}`,
        perWeek: `${signedNumber((inUnit(change, unit) / days) * 7, locale, 2)} ${unit}`,
      })}`,
      `- ${t("review.weightLowHigh", {
        low: formatLoad(Math.min(...all), unit, locale),
        high: formatLoad(Math.max(...all), unit, locale),
      })}`,
    ].join("\n"),
  );
  const rows = weekStarts(first.at, now)
    .slice(-MAX_WEEK_ROWS)
    .flatMap((week) => {
      const mine = entries.filter((e) => startOfWeek(e.at).getTime() === week.getTime());
      if (mine.length === 0) return [];
      const mean = mine.reduce((sum, e) => sum + e.weightG, 0) / mine.length;
      return [[toLocalDay(week), formatLoad(Math.round(mean), unit, locale), String(mine.length)]];
    });
  lines.push(
    `### ${t("review.weeklyWeight")}`,
    table([t("review.week"), t("review.average"), t("review.weighIns")], rows),
  );
  return lines.join("\n\n");
}

function conditionsText(scan: Scan, input: ReviewInput, t: T): string {
  const parts = [clock(scan.measuredAt)];
  if (scan.fasted !== null) parts.push(t(scan.fasted ? "review.fasted" : "review.fed"));
  if (scan.minutesSinceCaffeine !== null)
    parts.push(t("review.caffeine", { minutes: scan.minutesSinceCaffeine }));
  if (scan.location) parts.push(scan.location);
  const device = [scan.device, scan.deviceVersion].filter(Boolean).join(" ");
  if (device) parts.push(device);
  return parts.join(", ");
}

function scansSection(input: ReviewInput, t: T): string {
  const { locale, unit } = input;
  const scans = [...input.scans]
    .filter((s) => s.measuredAt <= input.now)
    .sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime());
  const lines = [`## ${t("review.scans")}`];
  const latest = scans.at(-1);
  if (!latest) {
    lines.push(t("review.none"));
    return lines.join("\n\n");
  }
  lines.push(t("review.scansNote"));
  const columns = SCAN_COLUMNS.map((key) => scanField(key));
  lines.push(
    table(
      [t("review.date"), ...columns.map((f) => t(f.label)), t("review.conditions")],
      scans.map((scan) => [
        toLocalDay(scan.measuredAt),
        ...columns.map((f) => {
          const value = scan[f.key];
          return value === null ? "—" : formatField(f, value, unit, locale);
        }),
        conditionsText(scan, input, t),
      ]),
    ),
  );

  // Everything the latest report printed, with the device's normal range.
  const values = SCAN_FIELDS.flatMap((field) => {
    const value = latest[field.key];
    if (value === null) return [];
    const range = latest.ranges?.[field.key];
    const status = rangeStatus(value, range);
    const edge = (b: number) => formatField(field, b, unit, locale);
    const band =
      range?.low === undefined
        ? range?.high === undefined
          ? ""
          : `≤ ${edge(range.high)}`
        : range.high === undefined
          ? `≥ ${edge(range.low)}`
          : `${edge(range.low)}–${edge(range.high)}`;
    const bounds = status
      ? ` (${t("review.normal")} ${band}: ${t(`scanDetail.status.${status}`)})`
      : "";
    return [`- ${t(field.label)}: ${formatField(field, value, unit, locale)}${bounds}`];
  });
  if (latest.bodyType) values.push(`- ${t("scanForm.bodyType")}: ${latest.bodyType}`);
  lines.push(
    `### ${t("review.latestScan", { date: toLocalDay(latest.measuredAt) })}`,
    values.join("\n"),
  );

  // Regional lean mass, and its change since the first report that had it.
  const firstWithRegions = scans.find((s) => s.segments.some((seg) => seg.leanG !== null));
  if (latest.segments.length > 0) {
    const regionRows = BODY_REGIONS.flatMap((region) => {
      const seg = latest.segments.find((s) => s.region === region);
      if (!seg) return [];
      const before = firstWithRegions?.segments.find((s) => s.region === region)?.leanG ?? null;
      const mass = (g: number | null) =>
        g === null ? "—" : formatField(REGION_MASS, g, unit, locale);
      return [
        [
          t(`region.${region}`),
          mass(seg.leanG),
          mass(seg.fatG),
          seg.leanImbalanceX10 === null
            ? "—"
            : `${signedNumber(seg.leanImbalanceX10 / 10, locale)}%`,
          firstWithRegions && firstWithRegions !== latest && before !== null && seg.leanG !== null
            ? `${signedNumber(inUnit(seg.leanG - before, unit), locale, 2, true)} ${unit}`
            : "—",
        ],
      ];
    });
    lines.push(
      `### ${t("review.regions")}`,
      table(
        [
          t("review.region"),
          t("review.lean"),
          t("review.fat"),
          t("review.imbalance"),
          firstWithRegions && firstWithRegions !== latest
            ? t("review.leanSince", { date: toLocalDay(firstWithRegions.measuredAt) })
            : t("review.leanChange"),
        ],
        regionRows,
      ),
    );
  }
  return lines.join("\n\n");
}

function bloodPressureSection(input: ReviewInput, start: Date, t: T): string {
  const { now } = input;
  const readings = input.readings
    .filter((r) => r.measuredAt >= start && r.measuredAt <= now)
    .sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime());
  const lines = [`## ${t("review.bp")}`];
  if (readings.length === 0) {
    lines.push(t("review.none"));
    return lines.join("\n\n");
  }
  const home = readings.filter((r) => r.location === "home");
  const days = Math.ceil((now.getTime() - start.getTime()) / DAY_MS);
  const average = averageReadings(home, now, days);
  const summary = average
    ? `- ${t("review.bpHome", {
        count: average.count,
        systolic: average.systolic,
        diastolic: average.diastolic,
        pulse: average.pulse ?? "—",
      })}`
    : `- ${t("review.bpNoHome")}`;
  const list = readings
    .slice(-RECENT_READINGS)
    .reverse()
    .map(
      (r) =>
        `- ${toLocalDay(r.measuredAt)} ${clock(r.measuredAt)}: ${String(r.systolic)}/${String(r.diastolic)} mmHg${
          r.pulse === null ? "" : `, ${t("review.pulse", { pulse: r.pulse })}`
        } (${t(`bp.location.${r.location}`)})`,
    );
  lines.push(summary, `### ${t("review.bpRecent")}`, list.join("\n"));
  return lines.join("\n\n");
}

function tapeSection(input: ReviewInput, start: Date, t: T): string {
  const days = input.tapeDays
    .map((d) => ({ ...d, at: fromLocalDay(d.measuredOn) }))
    .filter((d) => d.at >= start && d.at <= input.now)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  if (days.length === 0) return "";
  const kinds = TAPE_KINDS.filter((kind) => days.some((d) => d.values[kind] !== undefined));
  const cm = (mm: number | undefined) =>
    mm === undefined ? "—" : formatNumber(mm / 10, input.locale);
  return [
    `## ${t("review.tape")}`,
    table(
      [t("review.date"), ...kinds.map((kind) => t(`tape.${kind}`))],
      days.map((d) => [toLocalDay(d.at), ...kinds.map((kind) => cm(d.values[kind]))]),
    ),
  ].join("\n\n");
}

/**
 * A plain-text summary of training and body measurements, with a request for review, to paste
 * into an assistant of the user's choice. Built on this device; nothing is sent anywhere.
 */
export function reviewText(input: ReviewInput, t: T): string {
  const { now } = input;
  const earliest = [
    ...input.workouts.map((w) => w.startedAt),
    ...input.bodyWeights.map((e) => fromLocalDay(e.measuredOn)),
    ...input.readings.map((r) => r.measuredAt),
  ].reduce<Date | null>((min, d) => (min === null || d < min ? d : min), null);
  const start = reviewStart(now, input.weeks) ?? startOfWeek(earliest ?? now);
  const period =
    input.weeks === null
      ? t("review.periodAll", { from: toLocalDay(start), to: toLocalDay(now) })
      : t("review.periodWeeks", {
          weeks: input.weeks,
          from: toLocalDay(start),
          to: toLocalDay(now),
        });
  const context = input.context.trim();
  return [
    `# ${t("review.heading")}`,
    t("review.generated", { date: toLocalDay(now), period, unit: input.unit }),
    `## ${t("review.request")}`,
    t("review.brief"),
    `## ${t("review.aboutMe")}`,
    context === "" ? t("review.noContext") : context,
    trainingSection(input, start, t),
    templatesSection(input, t),
    weightSection(input, start, t),
    scansSection(input, t),
    bloodPressureSection(input, start, t),
    tapeSection(input, start, t),
  ]
    .filter((part) => part !== "")
    .join("\n\n")
    .concat("\n");
}
