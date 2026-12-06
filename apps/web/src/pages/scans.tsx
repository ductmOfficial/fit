import { comparabilityIssues, dueStatus, type MassUnit } from "@fit/core";
import { DEFAULT_SETTINGS, type Scan } from "@fit/db";
import { Link } from "@tanstack/react-router";
import {
  CalendarClockIcon,
  ChevronRightIcon,
  DumbbellIcon,
  FlameIcon,
  GaugeIcon,
  ListIcon,
  PercentIcon,
  PlusIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  WeightIcon,
  type LucideIcon,
} from "lucide-react";

import { BodyNav } from "../components/body-nav";
import {
  Eyebrow,
  Hero,
  HeroStat,
  IconTile,
  TrendChart,
  type TileTone,
} from "../components/fitness";
import { CARD, type Tone } from "../components/metrics";
import { useScans, useSettings } from "../db/queries";
import { useT } from "../i18n/translate";
import { changeText, downTone, dueText, muscleTone, type T } from "../lib/body-format";
import { formatClockTime, formatDate } from "../lib/format";
import { usePreferences, type Locale } from "../lib/preferences";
import { formatField, scanField, type ScanField } from "../lib/scan-fields";
import { useNow } from "../lib/use-now";

interface Measure {
  readonly key: "weightG" | "fatMassG" | "smmG" | "pbfX10" | "visceralLevel";
  readonly icon: LucideIcon;
  readonly tile: TileTone;
  readonly tone: (change: number) => Tone;
  /** Shown on a phone too; the rest only from the medium breakpoint. */
  readonly onPhone: boolean;
}

const MEASURES: readonly Measure[] = [
  { key: "weightG", icon: WeightIcon, tile: "neutral", tone: downTone, onPhone: true },
  { key: "fatMassG", icon: FlameIcon, tile: "fat", tone: downTone, onPhone: true },
  { key: "smmG", icon: DumbbellIcon, tile: "muscle", tone: muscleTone, onPhone: true },
  { key: "pbfX10", icon: PercentIcon, tile: "fat", tone: downTone, onPhone: false },
  { key: "visceralLevel", icon: GaugeIcon, tile: "neutral", tone: downTone, onPhone: false },
];

const TONE_CLASS: Readonly<Record<Tone, string>> = {
  good: "text-[var(--fit-good)]",
  bad: "text-[var(--fit-warn)]",
  neutral: "text-sen-fg-muted",
};

/** Columns shared by the header and each row from the medium breakpoint. */
const ROW_GRID =
  "@3xl:grid @3xl:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)_1.25rem] @3xl:items-center @3xl:gap-4";
const METRIC_GRID = "grid grid-cols-3 gap-2 @3xl:grid-cols-5 @3xl:gap-4";

function shortDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric" }).format(date);
}

function ScansHero({ scans, unit }: { readonly scans: readonly Scan[]; readonly unit: MassUnit }) {
  const t = useT();
  const { locale } = usePreferences();
  const now = useNow(60_000);
  const intervals = (useSettings().data ?? DEFAULT_SETTINGS).reminderDays;
  const latest = scans[0];
  const first = scans.at(-1);
  const span =
    !latest || !first
      ? null
      : scans.length === 1
        ? t("metrics.spanOne", { date: formatDate(latest.measuredAt, locale) })
        : t("metrics.span", {
            count: scans.length,
            from: formatDate(first.measuredAt, locale),
            to: formatDate(latest.measuredAt, locale),
          });

  const since = (
    key: ScanField["key"],
    label: string,
    icon: LucideIcon,
    tone: (c: number) => Tone,
  ) => {
    if (!latest || !first || scans.length < 2) return null;
    const a = first[key];
    const b = latest[key];
    if (a === null || b === null) return null;
    const field = scanField(key);
    return (
      <HeroStat
        icon={icon}
        label={label}
        value={changeText(field, b - a, unit, locale, t)}
        tone={tone(b - a)}
      />
    );
  };
  const due = latest
    ? dueStatus({ scan: latest.measuredAt, tape: null, bp: null }, intervals, now).find(
        (s) => s.measurement === "scan",
      )
    : undefined;
  const firstDate = first ? shortDate(first.measuredAt, locale) : "";

  return (
    <Hero labelledBy="scans-title">
      <div className="flex max-w-xl flex-col gap-1.5">
        <Eyebrow>{t("scans.eyebrow")}</Eyebrow>
        <h1
          id="scans-title"
          className="font-display text-[2.5rem] leading-none font-bold md:text-[3.25rem]"
        >
          {t("scans.heading")}
        </h1>
        {span && <p className="text-sen-sm text-[var(--fit-hero-muted)]">{span}</p>}
      </div>
      {latest && (
        <dl className="grid grid-cols-2 gap-4 @md:grid-cols-3 @2xl:gap-8 @5xl:max-w-[calc(100%-18rem)]">
          {since("fatMassG", t("scans.fatSince", { date: firstDate }), FlameIcon, downTone)}
          {since("smmG", t("scans.muscleSince", { date: firstDate }), DumbbellIcon, muscleTone)}
          {due && (
            <HeroStat icon={CalendarClockIcon} label={t("scans.next")} value={dueText(t, due)} />
          )}
        </dl>
      )}
      <Link
        to="/body/scans/new"
        className="inline-flex min-h-11 items-center justify-center gap-1.5 self-stretch rounded-[10px] bg-sen-accent px-[1.125rem] font-bold text-sen-on-accent no-underline hover:bg-sen-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fit-lime)] sm:self-start"
      >
        <PlusIcon aria-hidden="true" className="size-4" />
        {t("scans.add")}
      </Link>
    </Hero>
  );
}

function Trends({ scans, unit }: { readonly scans: readonly Scan[]; readonly unit: MassUnit }) {
  const t = useT();
  const { locale } = usePreferences();
  if (scans.length < 2) return null;
  const oldestFirst = [...scans].reverse();
  const items = MEASURES.slice(0, 4).flatMap((m) => {
    const points = oldestFirst.flatMap((s) => {
      const v = s[m.key];
      return v === null ? [] : [{ value: v, date: s.measuredAt }];
    });
    const a = points[0];
    const b = points.at(-1);
    if (points.length < 2 || !a || !b) return [];
    const field = scanField(m.key);
    const label = t(field.label);
    return [{ m, field, label, points, change: b.value - a.value, last: b.value }];
  });
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby="scans-trends"
      className={`flex flex-col gap-4 rounded-2xl p-4 md:p-5 ${CARD}`}
    >
      <div className="flex min-h-11 items-center gap-2.5">
        <IconTile icon={TrendingUpIcon} tone="lime" />
        <h2 id="scans-trends" className="text-base font-semibold">
          {t("scans.trends")}
        </h2>
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4 lg:gap-6">
        {items.map(({ m, field, label, points, change, last }) => (
          <li key={m.key} className="flex min-w-0 flex-col gap-1.5">
            <span className="flex items-center gap-2 text-sen-sm text-sen-fg-muted">
              <IconTile icon={m.icon} tone={m.tile} size="sm" />
              {label}
            </span>
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-[2rem] leading-none font-bold tabular-nums">
                {formatField(field, last, unit, locale)}
              </span>
              <span className={`text-xs tabular-nums ${TONE_CLASS[m.tone(change)]}`}>
                {changeText(field, change, unit, locale, t)}
              </span>
            </span>
            <TrendChart
              values={points.map((p) => p.value)}
              dates={points.map((p) => shortDate(p.date, locale))}
              label={t("scans.trend", {
                label,
                count: points.length,
                values: points.map((p) => formatField(field, p.value, unit, locale)).join(", "),
              })}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function conditionsText(scan: Scan, t: T, locale: Locale): string {
  return [
    formatClockTime(scan.measuredAt, locale),
    scan.location,
    scan.fasted === null ? null : scan.fasted ? t("scanDetail.fasted") : t("scanDetail.notFasted"),
  ]
    .filter(Boolean)
    .join(" · ");
}

function ScanRow({
  scan,
  before,
  latest,
  unit,
}: {
  readonly scan: Scan;
  readonly before: Scan | undefined;
  readonly latest: boolean;
  readonly unit: MassUnit;
}) {
  const t = useT();
  const { locale } = usePreferences();
  const differs = before ? comparabilityIssues(scan, before).length > 0 : false;
  const day = new Intl.DateTimeFormat(locale, { day: "numeric" }).format(scan.measuredAt);
  const month = new Intl.DateTimeFormat(locale, { month: "short" }).format(scan.measuredAt);
  return (
    <li className="@3xl:border-t @3xl:border-[var(--fit-line)]">
      <Link
        to="/body/scans/$scanId"
        params={{ scanId: scan.id }}
        className={`flex flex-col gap-3 rounded-2xl border border-[var(--fit-line)] bg-[var(--fit-card)] p-4 text-sen-fg no-underline hover:bg-[var(--fit-row-hover)] @3xl:rounded-none @3xl:border-0 @3xl:bg-transparent @3xl:px-5 @3xl:py-3.5 ${ROW_GRID}`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="inline-flex h-12 min-w-11 shrink-0 flex-col items-center justify-center rounded-[10px] bg-sen-surface px-1.5"
          >
            <span className="font-display text-[1.375rem] leading-none font-bold">{day}</span>
            <span className="text-[0.625rem] whitespace-nowrap text-sen-fg-muted uppercase">
              {month}
            </span>
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex flex-wrap items-center gap-2 font-semibold">
              {formatDate(scan.measuredAt, locale)}
              {latest && (
                <span className="rounded-sen-full bg-[var(--fit-lime)] px-2 py-0.5 text-[0.625rem] font-bold text-[#1a2e05] uppercase">
                  {t("scans.latest")}
                </span>
              )}
            </span>
            <span className="text-xs text-sen-fg-muted">{conditionsText(scan, t, locale)}</span>
            {differs && (
              <span className="mt-1 inline-flex items-center gap-1 self-start rounded-sen-full bg-[var(--fit-warn-bg)] px-2 py-0.5 text-xs text-[var(--fit-warn-text)]">
                <TriangleAlertIcon aria-hidden="true" className="size-3" />
                {t("scans.differs")}
              </span>
            )}
          </span>
          <ChevronRightIcon
            aria-hidden="true"
            className="size-5 shrink-0 text-sen-fg-muted @3xl:hidden"
          />
        </div>
        <dl className={METRIC_GRID}>
          {MEASURES.map((m) => {
            const field = scanField(m.key);
            const value = scan[m.key];
            const previous = before?.[m.key] ?? null;
            const change = value !== null && previous !== null ? value - previous : null;
            return (
              <div
                key={m.key}
                className={`min-w-0 flex-col gap-0.5 @3xl:items-end @3xl:text-right ${m.onPhone ? "flex" : "hidden @3xl:flex"}`}
              >
                <dt className="flex items-center gap-1 text-xs text-sen-fg-muted @3xl:sr-only">
                  <m.icon aria-hidden="true" className="size-3.5" />
                  {t(`scans.col.${m.key}`)}
                </dt>
                <dd className="font-display text-2xl leading-none font-bold tabular-nums">
                  {value === null ? "—" : formatField(field, value, unit, locale)}
                </dd>
                <dd
                  className={`text-xs tabular-nums ${change === null ? "text-sen-fg-muted" : TONE_CLASS[m.tone(change)]}`}
                >
                  {change === null
                    ? before
                      ? ""
                      : t("scans.first")
                    : changeText(field, change, unit, locale, t)}
                </dd>
              </div>
            );
          })}
        </dl>
        <ChevronRightIcon
          aria-hidden="true"
          className="hidden size-5 text-sen-fg-muted @3xl:block"
        />
      </Link>
    </li>
  );
}

function ScanList({ scans, unit }: { readonly scans: readonly Scan[]; readonly unit: MassUnit }) {
  const t = useT();
  return (
    <section aria-labelledby="scans-list" className="@container">
      <div className="flex flex-col gap-3 @3xl:gap-0 @3xl:overflow-hidden @3xl:rounded-2xl @3xl:border @3xl:border-[var(--fit-line)] @3xl:bg-[var(--fit-card)]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 @3xl:px-5 @3xl:pt-4 @3xl:pb-3">
          <IconTile icon={ListIcon} />
          <h2 id="scans-list" className="text-base font-semibold">
            {t("scans.list")}
          </h2>
          <p className="text-sen-sm text-sen-fg-muted">{t("scans.listNote")}</p>
        </div>
        {/* Column names for sighted users; each value carries its own name for screen readers. */}
        <div
          aria-hidden="true"
          className={`hidden bg-sen-surface px-5 py-2.5 text-xs font-medium text-sen-fg-muted ${ROW_GRID}`}
        >
          <span>{t("scans.date")}</span>
          <span className={METRIC_GRID}>
            {MEASURES.map((m) => (
              <span key={m.key} className="flex items-center justify-end gap-1.5 text-right">
                <m.icon className="size-3.5 shrink-0" />
                {t(`scans.col.${m.key}`)}
              </span>
            ))}
          </span>
          <span />
        </div>
        <ul className="flex flex-col gap-2.5 @3xl:gap-0 @3xl:[&>li:first-child]:border-t-0">
          {scans.map((scan, i) => (
            <ScanRow key={scan.id} scan={scan} before={scans[i + 1]} latest={i === 0} unit={unit} />
          ))}
        </ul>
      </div>
    </section>
  );
}

export function ScansPage() {
  const t = useT();
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const scans = useScans();
  const list = scans.data ?? [];

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <ScansHero scans={list} unit={unit} />
      <BodyNav />
      <p className="text-sen-sm text-sen-fg-muted">{t("scans.intro")}</p>
      {scans.isPending && <p role="status">{t("library.loading")}</p>}
      {scans.isSuccess && list.length === 0 && (
        <p className={`rounded-2xl p-4 text-sen-fg-muted ${CARD}`}>{t("scans.empty")}</p>
      )}
      {list.length > 0 && (
        <>
          <Trends scans={list} unit={unit} />
          <ScanList scans={list} unit={unit} />
        </>
      )}
    </div>
  );
}
