import {
  HOME_REFERENCE,
  averageReadings,
  dueStatus,
  goalProgress,
  rangeStatus,
  trackDomain,
  weeklyPace,
  weeksToTarget,
  type DueStatus,
  type GoalKind,
  type MassUnit,
  type Measurement,
} from "@fit/core";
import { DEFAULT_SETTINGS, TAPE_KINDS, type BloodPressure, type Scan, type TapeDay } from "@fit/db";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";

import { BodyNav } from "../components/body-nav";
import {
  BpScatter,
  CompositionBars,
  DeltaBars,
  GoalBars,
  KpiTile,
  MetricsCard,
  RangeTracks,
  type MetricsLink,
  type RangeRow,
  type Tone,
} from "../components/metrics";
import { useLastMeasured, useReadings, useScans, useSettings, useTapeDays } from "../db/queries";
import type { MessageKey } from "../i18n/messages";
import { useT, type Vars } from "../i18n/translate";
import { fromLocalDay } from "../lib/day";
import { isDemo } from "../lib/demo";
import { formatDate, formatNumber } from "../lib/format";
import { usePreferences, type Locale } from "../lib/preferences";
import { formatField, formatFieldNumber, scanField, type ScanField } from "../lib/scan-fields";
import { useNow } from "../lib/use-now";

type T = (key: MessageKey, vars?: Vars) => string;

/** Changes in skeletal muscle under this are within a bioimpedance scale's error. */
const SMM_NOISE_G = 1000;
/** Fields placed on the range tracks, when the latest report has a value and a range. */
const RANGED: readonly ScanField["key"][] = [
  "pbfX10",
  "fatMassG",
  "bmiX10",
  "whrX100",
  "visceralLevel",
  "mineralG",
  "smmG",
];
const COMPOSITION_ROWS = 4;
const TREND_POINTS = 8;
const DUE_PAGES: Readonly<Record<Measurement, MetricsLink>> = {
  scan: "/body/scans",
  tape: "/body/tape",
  bp: "/body/bp",
};
const DUE_NAMES: Readonly<Record<Measurement, MessageKey>> = {
  scan: "bodyNav.scans",
  tape: "bodyNav.tape",
  bp: "bodyNav.bp",
};
const GOAL_LABELS: Readonly<Record<GoalKind, MessageKey>> = {
  weight: "metrics.goal.weight",
  fat: "metrics.goal.fat",
  pbf: "metrics.goal.pbf",
};
const GOAL_FIELDS: Readonly<Record<GoalKind, ScanField["key"]>> = {
  weight: "weightG",
  fat: "fatMassG",
  pbf: "pbfX10",
};

function signed(text: string, value: number): string {
  return value > 0 ? `+${text}` : value < 0 ? `−${text}` : `±${text}`;
}

function shortDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric" }).format(date);
}

function dueText(t: T, status: DueStatus): string {
  const { daysLeft } = status;
  if (daysLeft === null) return t("reminders.never");
  if (daysLeft < -1) return t("reminders.overdue", { days: -daysLeft });
  if (daysLeft === -1) return t("reminders.overdueOne");
  if (daysLeft === 0) return t("reminders.dueToday");
  if (daysLeft === 1) return t("reminders.dueTomorrow");
  return t("reminders.dueIn", { days: daysLeft });
}

function DueChips() {
  const t = useT();
  const now = useNow(60_000);
  const last = useLastMeasured();
  const intervals = (useSettings().data ?? DEFAULT_SETTINGS).reminderDays;
  if (!last.data) return null;
  const statuses = dueStatus(
    {
      scan: last.data.scan,
      tape: last.data.tape === null ? null : fromLocalDay(last.data.tape),
      bp: last.data.bp,
    },
    intervals,
    now,
  );
  return (
    <ul aria-label={t("reminders.title")} className="flex flex-wrap gap-2">
      {statuses.map((s) => {
        const due = s.daysLeft === null || s.daysLeft <= 0;
        return (
          <li key={s.measurement}>
            <Link
              to={DUE_PAGES[s.measurement]}
              className={`inline-flex min-h-9 items-center rounded-sen-md px-3 text-sen-sm no-underline hover:underline ${due ? "bg-[var(--fit-warn-bg)] text-[var(--fit-warn-text)]" : "bg-sen-surface text-sen-fg-muted"}`}
            >
              {t(DUE_NAMES[s.measurement])} · {dueText(t, s)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Kpis({ scans, unit }: { readonly scans: readonly Scan[]; readonly unit: MassUnit }) {
  const t = useT();
  const { locale } = usePreferences();
  const first = scans[0];
  const latest = scans.at(-1);
  if (!first || !latest) return null;
  const recent = scans.slice(-TREND_POINTS);
  const several = scans.length > 1;

  const tile = (key: ScanField["key"], tone: (change: number) => Tone, note?: string) => {
    const field = scanField(key);
    const now = latest[key];
    if (now === null) return null;
    const then = first[key];
    const change = several && then !== null ? now - then : null;
    const changeText =
      change === null
        ? null
        : field.kind === "tenths"
          ? t("metrics.points", {
              change: signed(formatNumber(Math.abs(change) / 10, locale), change),
            })
          : signed(formatField(field, Math.abs(change), unit, locale), change);
    return (
      <KpiTile
        key={key}
        label={t(field.label)}
        value={formatField(field, now, unit, locale)}
        change={
          changeText && note && change !== null && Math.abs(change) < SMM_NOISE_G
            ? `${changeText}, ${note}`
            : changeText
        }
        tone={change === null ? "neutral" : tone(change)}
        trend={recent.flatMap((s) => (s[key] === null ? [] : [s[key]]))}
      />
    );
  };
  const down = (change: number): Tone => (change < 0 ? "good" : change > 0 ? "bad" : "neutral");
  const target = latest.targetWeightG;
  const towardsTarget = (change: number): Tone =>
    target === null || change === 0
      ? "neutral"
      : Math.sign(change) === Math.sign(target - first.weightG)
        ? "good"
        : "bad";
  const muscle = (change: number): Tone =>
    Math.abs(change) < SMM_NOISE_G ? "neutral" : change > 0 ? "good" : "bad";

  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tile("weightG", towardsTarget)}
      {tile("fatMassG", down)}
      {tile("smmG", muscle, t("metrics.noise"))}
      {tile("pbfX10", down)}
    </dl>
  );
}

function Composition({
  scans,
  unit,
}: {
  readonly scans: readonly Scan[];
  readonly unit: MassUnit;
}) {
  const t = useT();
  const { locale } = usePreferences();
  const withFat = scans.filter((s) => s.fatMassG !== null).slice(-COMPOSITION_ROWS);
  const first = withFat[0];
  const latest = withFat.at(-1);
  if (!first || !latest) return null;
  const mass = scanField("weightG");
  const show = (g: number) => formatField(mass, g, unit, locale);
  const bare = (g: number) => formatFieldNumber(mass, g, unit, locale, 1, true);
  const weightChange = latest.weightG - first.weightG;
  const fatChange = (latest.fatMassG ?? 0) - (first.fatMassG ?? 0);
  const leanChange = weightChange - fatChange;
  return (
    <MetricsCard
      id="metrics-composition"
      title={t("metrics.composition")}
      link={{ to: "/body/scans", label: t("bodyNav.scans") }}
    >
      <CompositionBars
        rows={withFat.map((s) => {
          const fatG = s.fatMassG ?? 0;
          const leanG = s.weightG - fatG;
          return {
            label: shortDate(s.measuredAt, locale),
            leanG,
            fatG,
            leanText: bare(leanG),
            fatText: bare(fatG),
            srText: t("metrics.compositionRow", { lean: show(leanG), fat: show(fatG) }),
            totalText: show(s.weightG),
          };
        })}
        legend={{ lean: t("metrics.legend.lean"), fat: t("metrics.legend.fat") }}
      />
      {withFat.length > 1 && (
        <p className="text-sen-sm text-sen-fg-muted">
          {t("metrics.compositionNote", {
            from: shortDate(first.measuredAt, locale),
            weight: signed(show(Math.abs(weightChange)), weightChange),
            fat: signed(show(Math.abs(fatChange)), fatChange),
            lean: signed(show(Math.abs(leanChange)), leanChange),
          })}
        </p>
      )}
    </MetricsCard>
  );
}

function Ranges({ scans, unit }: { readonly scans: readonly Scan[]; readonly unit: MassUnit }) {
  const t = useT();
  const { locale } = usePreferences();
  const latest = scans.at(-1);
  const first = scans.length > 1 ? scans[0] : undefined;
  if (!latest) return null;
  const rows = RANGED.flatMap((key): RangeRow[] => {
    const value = latest[key];
    const range = latest.ranges?.[key];
    const status = rangeStatus(value, range);
    if (value === null || !range || !status) return [];
    const previous = first?.[key] ?? null;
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
  if (rows.length === 0) return null;
  return (
    <MetricsCard
      id="metrics-ranges"
      title={t("metrics.ranges", { date: formatDate(latest.measuredAt, locale) })}
      link={{ to: "/body/scans", label: t("metrics.details") }}
    >
      <div className="flex flex-wrap gap-4 text-sen-sm text-sen-fg-muted">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-4 rounded-sen-full bg-[var(--fit-band)]" />
          {t("metrics.band")}
        </span>
        {first && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-sen-full bg-sen-fg-muted" />
            {t("metrics.earlier", { date: formatDate(first.measuredAt, locale) })}
          </span>
        )}
      </div>
      <RangeTracks rows={rows} />
    </MetricsCard>
  );
}

function Regions({ scans, unit }: { readonly scans: readonly Scan[]; readonly unit: MassUnit }) {
  const t = useT();
  const { locale } = usePreferences();
  const withRegions = scans.filter((s) => s.segments.some((seg) => seg.leanG !== null));
  const first = withRegions[0];
  const latest = withRegions.at(-1);
  if (!first || !latest || first === latest) return null;
  const mass = scanField("weightG");
  const rows = latest.segments.flatMap((seg) => {
    const before = first.segments.find((s) => s.region === seg.region)?.leanG;
    if (seg.leanG === null || before === undefined || before === null) return [];
    const change = seg.leanG - before;
    return [
      {
        key: seg.region,
        label: t(`region.${seg.region}`),
        change,
        changeText: signed(formatFieldNumber(mass, Math.abs(change), unit, locale, 2), change),
      },
    ];
  });
  if (rows.length === 0) return null;
  return (
    <MetricsCard
      id="metrics-regions"
      title={t("metrics.regions")}
      link={{ to: "/body/regions", label: t("bodyNav.regions") }}
    >
      <p className="text-sen-sm text-sen-fg-muted">
        {t("metrics.regionsSpan", {
          from: formatDate(first.measuredAt, locale),
          to: formatDate(latest.measuredAt, locale),
          unit,
        })}
      </p>
      <DeltaBars rows={rows} />
    </MetricsCard>
  );
}

function BloodPressureBlock({ readings }: { readonly readings: readonly BloodPressure[] }) {
  const t = useT();
  const { locale } = usePreferences();
  if (readings.length === 0) return null;
  const home = readings.filter((r) => r.location === "home");
  const latestHome = home[0];
  const average = latestHome ? averageReadings(home, latestHome.measuredAt, 30) : null;
  const elsewhere = readings.some((r) => r.location !== "home");
  return (
    <MetricsCard
      id="metrics-bp"
      title={t("metrics.bp")}
      link={{ to: "/body/bp", label: t("bodyNav.bp") }}
    >
      <div className="flex flex-wrap gap-3 text-sen-sm text-sen-fg-muted">
        {home.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-sen-full bg-[var(--fit-chart-line)]" />
            {t("bp.location.home")}
          </span>
        )}
        {elsewhere && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 bg-[var(--fit-fat)]" />
            {t("metrics.bpElsewhere")}
          </span>
        )}
        <span>
          {t("metrics.bpReference", {
            systolic: HOME_REFERENCE.systolic,
            diastolic: HOME_REFERENCE.diastolic,
          })}
        </span>
      </div>
      <BpScatter
        points={readings.map((r) => ({
          id: r.id,
          systolic: r.systolic,
          diastolic: r.diastolic,
          home: r.location === "home",
        }))}
        reference={HOME_REFERENCE}
        label={t("metrics.bpChart", {
          readings: readings
            .map(
              (r) =>
                `${String(r.systolic)}/${String(r.diastolic)} ${t(`bp.location.${r.location}`)}`,
            )
            .join(", "),
        })}
        axisLabels={{ x: t("bp.systolicShort"), y: t("bp.diastolicShort") }}
      />
      {average && latestHome && (
        <p className="text-sen-sm text-sen-fg-muted">
          {t("metrics.bpAverage", {
            date: formatDate(latestHome.measuredAt, locale),
            systolic: average.systolic,
            diastolic: average.diastolic,
            count: average.count,
          })}
        </p>
      )}
    </MetricsCard>
  );
}

function Goals({ scans, unit }: { readonly scans: readonly Scan[]; readonly unit: MassUnit }) {
  const t = useT();
  const { locale } = usePreferences();
  const first = scans[0];
  const latest = scans.at(-1);
  if (!first || !latest || first === latest) return null;
  const goals = goalProgress(first, latest);
  if (goals.length === 0) return null;
  const pace = weeklyPace(first, latest);
  const mass = scanField("weightG");
  // The ETA follows fat while it is above normal, then the scale's weight target.
  const fatGoal = goals.find((g) => g.kind === "fat" && g.share < 1);
  const weightGoal = goals.find((g) => g.kind === "weight" && g.share < 1);
  const eta =
    fatGoal && pace?.fatG != null
      ? {
          key: "metrics.eta" as const,
          weeks: weeksToTarget(fatGoal.current, fatGoal.target, pace.fatG),
        }
      : weightGoal && pace
        ? {
            key: "metrics.etaWeight" as const,
            weeks: weeksToTarget(weightGoal.current, weightGoal.target, pace.weightG),
          }
        : null;
  const weeks = eta?.weeks ?? null;
  return (
    <MetricsCard id="metrics-goals" title={t("metrics.goals")}>
      <GoalBars
        rows={goals.map((g) => {
          const field = scanField(GOAL_FIELDS[g.kind]);
          const show = (v: number) => formatField(field, v, unit, locale);
          return {
            key: g.kind,
            label: t(GOAL_LABELS[g.kind], { target: show(g.target) }),
            share: g.share,
            reached: g.share >= 1,
            doneText:
              g.share >= 1
                ? t("metrics.goalReached")
                : t("metrics.goalDone", {
                    done: show(Math.max(0, g.done)),
                    total: show(g.total),
                  }),
          };
        })}
      />
      {pace && (
        <p className="text-sen-sm text-sen-fg-muted">
          {pace.fatG === null
            ? t("metrics.paceWeight", {
                weight: signed(
                  formatField(mass, Math.round(Math.abs(pace.weightG)), unit, locale, 2),
                  pace.weightG,
                ),
              })
            : t("metrics.pace", {
                weight: signed(
                  formatField(mass, Math.round(Math.abs(pace.weightG)), unit, locale, 2),
                  pace.weightG,
                ),
                fat: signed(
                  formatField(mass, Math.round(Math.abs(pace.fatG)), unit, locale, 2),
                  pace.fatG,
                ),
              })}
          {eta && weeks !== null && weeks > 0 && (
            <>
              {" "}
              {t(eta.key, {
                weeks,
                date: formatDate(
                  new Date(latest.measuredAt.getTime() + weeks * 7 * 24 * 60 * 60 * 1000),
                  locale,
                ),
              })}
            </>
          )}
        </p>
      )}
    </MetricsCard>
  );
}

const TAPE_SHORT: Readonly<Partial<Record<(typeof TAPE_KINDS)[number], MessageKey>>> = {
  waist: "metrics.tape.waist",
  hip: "metrics.tape.hip",
  chest: "metrics.tape.chest",
};

function Tape({ days }: { readonly days: readonly TapeDay[] }) {
  const t = useT();
  const { locale } = usePreferences();
  const latest = days.at(-1);
  if (!latest) return null;
  const cm = (mm: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mm / 10);
  const parts = (Object.keys(TAPE_SHORT) as (keyof typeof TAPE_SHORT)[]).flatMap((kind) => {
    const value = latest.values[kind];
    const label = TAPE_SHORT[kind];
    return value === undefined || !label ? [] : [`${t(label)} ${cm(value)} cm`];
  });
  const { waist, hip } = latest.values;
  if (waist !== undefined && hip !== undefined) {
    parts.push(
      `${t("tape.whr")} ${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(waist / hip)}`,
    );
  }
  return (
    <MetricsCard
      id="metrics-tape"
      title={t("metrics.tape", { date: formatDate(fromLocalDay(latest.measuredOn), locale) })}
      link={{ to: "/body/tape", label: t("bodyNav.tape") }}
    >
      <p className="text-sen-sm">{parts.join(" · ")}</p>
    </MetricsCard>
  );
}

/** The first page: body metrics from the reports, then blood pressure, tape and goals. */
export function MetricsPage() {
  const t = useT();
  const { locale } = usePreferences();
  const scansQuery = useScans();
  const readings = useReadings();
  const tape = useTapeDays();
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  // Reports come newest first; the page reads them oldest first.
  const scans = [...(scansQuery.data ?? [])].reverse();
  const first = scans[0];
  const latest = scans.at(-1);
  // Blocks appear together, so the page does not reflow while queries settle.
  const ready = !scansQuery.isPending && !readings.isPending && !tape.isPending;

  return (
    <section aria-labelledby="metrics-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 id="metrics-title" className="text-2xl font-semibold">
            {t("metrics.title")}
          </h1>
          {first && latest && (
            <p className="text-sen-sm text-sen-fg-muted">
              {scans.length === 1
                ? t("metrics.spanOne", { date: formatDate(latest.measuredAt, locale) })
                : t("metrics.span", {
                    count: scans.length,
                    from: formatDate(first.measuredAt, locale),
                    to: formatDate(latest.measuredAt, locale),
                  })}
            </p>
          )}
        </div>
        <Link
          to="/body/scans/new"
          className="inline-flex min-h-11 items-center gap-2 rounded-sen-md border border-sen-border px-3 font-semibold no-underline hover:bg-sen-surface-hover"
        >
          <PlusIcon aria-hidden="true" className="size-5" />
          {t("metrics.add")}
        </Link>
      </div>
      <BodyNav />
      <DueChips />

      {!ready && <p role="status">{t("metrics.loading")}</p>}
      {ready && scans.length === 0 && (
        <div className="flex flex-col gap-2 rounded-sen-lg border border-sen-border-subtle p-4">
          <h2 className="text-lg font-semibold">{t("metrics.emptyTitle")}</h2>
          <p className="text-sen-fg-muted">{t("metrics.emptyBody")}</p>
          {!isDemo() && (
            <p className="text-sen-sm text-sen-fg-muted">
              {t("demo.invite")}{" "}
              {/* A full page load: the demo database is chosen when the app starts. */}
              <a href="/?demo" className="text-sen-accent-text underline">
                {t("demo.try")}
              </a>
            </p>
          )}
        </div>
      )}

      {ready && (
        <>
          <Kpis scans={scans} unit={unit} />
          <Composition scans={scans} unit={unit} />
          <Ranges scans={scans} unit={unit} />
          {/* A lone card (no segments, or no readings) takes the full row. */}
          <div className="grid gap-4 md:grid-cols-2 md:[&>:only-child]:col-span-2">
            <Regions scans={scans} unit={unit} />
            <BloodPressureBlock readings={readings.data ?? []} />
          </div>
          <Goals scans={scans} unit={unit} />
          <Tape days={tape.data ?? []} />
        </>
      )}
    </section>
  );
}
