import { comparabilityIssues, rangeStatus, weightChange, type MassUnit } from "@fit/core";
import { BODY_REGIONS, DEFAULT_SETTINGS, deleteScan, type Scan } from "@fit/db";
import { Button, Select, SelectItem } from "@ductmofficial/sen-ui";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CoffeeIcon,
  DropletIcon,
  DumbbellIcon,
  FlameIcon,
  GaugeIcon,
  GitCompareArrowsIcon,
  HeartPulseIcon,
  ListIcon,
  MapPinIcon,
  PencilIcon,
  PercentIcon,
  PersonStandingIcon,
  ScanLineIcon,
  TargetIcon,
  Trash2Icon,
  UtensilsCrossedIcon,
  UtensilsIcon,
  WeightIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import {
  BodyFigure,
  ConditionChip,
  Eyebrow,
  Hero,
  HeroStat,
  IconTile,
  type RegionGains,
  type TileTone,
} from "../components/fitness";
import { RangeTracks, type Tone } from "../components/metrics";
import { useDbMutation, useReadings, useScans, useSettings } from "../db/queries";
import { useT } from "../i18n/translate";
import { changeText, downTone, muscleTone, rangeRows, signed } from "../lib/body-format";
import { formatClockTime, formatDate, formatNumber } from "../lib/format";
import { usePreferences, type Locale } from "../lib/preferences";
import { SCAN_FIELDS, scanField, toDisplay, unitOf, type ScanField } from "../lib/scan-fields";

const route = getRouteApi("/body/scans/$scanId");

function format(field: ScanField, stored: number, unit: MassUnit, locale: Locale): string {
  const value = new Intl.NumberFormat(locale, {
    maximumFractionDigits: field.decimals,
    minimumFractionDigits: field.decimals === 2 ? 2 : 0,
  }).format(toDisplay(field, stored, unit));
  const suffix = unitOf(field, unit);
  return suffix ? `${value} ${suffix}` : value;
}

function shortDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric" }).format(date);
}

/** Fields shown when comparing two reports. */
const COMPARED = ["weightG", "fatMassG", "smmG", "leanMassG", "pbfX10", "whrX100", "visceralLevel"];
/** Every field the device gives a range for, on the range tracks. */
const RANGED = SCAN_FIELDS.filter((f) => f.ranged).map((f) => f.key);
const GROUP_ICON: Readonly<Record<ScanField["group"], readonly [LucideIcon, TileTone]>> = {
  basic: [PersonStandingIcon, "neutral"],
  composition: [DropletIcon, "water"],
  energy: [ZapIcon, "lime"],
  goal: [TargetIcon, "lime"],
};
const HERO_STATS: readonly {
  key: ScanField["key"];
  icon: LucideIcon;
  tone: (change: number) => Tone;
}[] = [
  { key: "weightG", icon: WeightIcon, tone: downTone },
  { key: "fatMassG", icon: FlameIcon, tone: downTone },
  { key: "smmG", icon: DumbbellIcon, tone: muscleTone },
  { key: "pbfX10", icon: PercentIcon, tone: downTone },
];

/** A card below the hero, with an icon tile beside its title. */
function Card({
  id,
  icon,
  tone = "neutral",
  title,
  className = "",
  children,
}: {
  readonly id: string;
  readonly icon: LucideIcon;
  readonly tone?: TileTone;
  readonly title: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--fit-line)] bg-[var(--fit-card)] p-4 md:p-5 ${className}`}
    >
      <div className="flex min-h-11 items-center gap-2.5">
        <IconTile icon={icon} tone={tone} />
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

/** Two to four figures in a card, each with its icon. */
function Facts({
  items,
}: {
  readonly items: readonly (readonly [LucideIcon, TileTone, string, string])[];
}) {
  return (
    <dl className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      {items.map(([icon, tone, label, value]) => (
        // The tile sits inside the term so the list keeps only terms and details.
        <div key={label} className="relative flex min-h-8 flex-col justify-center pl-[2.625rem]">
          <dt className="text-xs text-sen-fg-muted">
            <span className="absolute top-1/2 left-0 flex -translate-y-1/2">
              <IconTile icon={icon} tone={tone} />
            </span>
            {label}
          </dt>
          <dd className="font-display text-[1.375rem] leading-tight font-semibold tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ScanDetailPage() {
  const t = useT();
  const { locale } = usePreferences();
  const navigate = useNavigate();
  const { scanId } = route.useParams();
  const scans = useScans();
  const readings = useReadings();
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const [compareId, setCompareId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const remove = useDbMutation(async (db, id: string) => {
    await deleteScan(db, id);
  });

  if (scans.isPending) return <p role="status">{t("library.loading")}</p>;
  // Newest first.
  const list = scans.data ?? [];
  const index = list.findIndex((s) => s.id === scanId);
  const scan = list[index];
  if (!scan) {
    return (
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">{t("scans.title")}</h1>
        <p role="alert">{t("scanForm.notFound")}</p>
        <Link to="/body/scans" className="text-sen-accent-text underline">
          {t("scans.title")}
        </Link>
      </section>
    );
  }

  const earlier: Scan | undefined = list[index + 1];
  const later: Scan | undefined = list[index - 1];
  const others = list.filter((s) => s.id !== scan.id);
  // By default, the report just before this one, or the next one for the oldest.
  const other: Scan | undefined = others.find((s) => s.id === compareId) ?? earlier ?? later;
  const pair: readonly [Scan, Scan] | null = other
    ? other.measuredAt < scan.measuredAt
      ? [other, scan]
      : [scan, other]
    : null;
  const change = pair ? weightChange(pair[0], pair[1]) : null;
  const issues = other ? comparabilityIssues(scan, other) : [];
  const mass = scanField("weightG");
  const deltaText = (g: number) => signed(format(mass, Math.abs(g), unit, locale), g);
  const value = (key: ScanField["key"]) => {
    const v = scan[key];
    return v === null ? null : format(scanField(key), v, unit, locale);
  };

  const conditions: readonly (readonly [LucideIcon, string])[] = [
    ...(scan.device
      ? [
          [
            ScanLineIcon,
            `${scan.device}${scan.deviceVersion ? ` · ${scan.deviceVersion}` : ""}`,
          ] as const,
        ]
      : []),
    ...(scan.location ? [[MapPinIcon, scan.location] as const] : []),
    ...(scan.fasted === null
      ? []
      : [
          [
            scan.fasted ? UtensilsCrossedIcon : UtensilsIcon,
            scan.fasted ? t("scanDetail.fasted") : t("scanDetail.notFasted"),
          ] as const,
        ]),
    ...(scan.minutesSinceCaffeine === null
      ? []
      : [[CoffeeIcon, t("scanDetail.caffeine", { minutes: scan.minutesSinceCaffeine })] as const]),
  ];

  const ranges = rangeRows(scan, earlier, RANGED, unit, locale, t);
  const station = (readings.data ?? []).filter((r) => r.scanId === scan.id);
  const energy = (
    [
      [ZapIcon, "lime", "bmrKcal"],
      [FlameIcon, "fat", "maintenanceKcal"],
    ] as const
  ).flatMap(([icon, tone, key]) => {
    const v = value(key);
    return v === null ? [] : [[icon, tone, t(scanField(key).label), v] as const];
  });
  const goals = (
    ["targetWeightG", "adjustWeightG", "adjustFatG", "adjustMuscleG"] as const
  ).flatMap((key) => {
    const v = scan[key];
    if (v === null) return [];
    const field = scanField(key);
    const text =
      key === "targetWeightG"
        ? format(field, v, unit, locale)
        : signed(format(field, Math.abs(v), unit, locale), v);
    return [[t(field.label), text] as const];
  });

  const segment = (region: (typeof BODY_REGIONS)[number]) =>
    scan.segments.find((s) => s.region === region);
  const gain = (region: (typeof BODY_REGIONS)[number]) => {
    const now = segment(region)?.leanG ?? null;
    const then = earlier?.segments.find((s) => s.region === region)?.leanG ?? null;
    return now === null || then === null ? null : now - then;
  };
  const gains = Object.fromEntries(BODY_REGIONS.map((r) => [r, gain(r)])) as unknown as RegionGains;
  const regionLabel = (region: (typeof BODY_REGIONS)[number], align: string) => {
    const seg = segment(region);
    if (!seg) return null;
    const g = gains[region];
    return (
      <div className={`flex flex-col gap-px ${align}`}>
        <span className="text-xs text-sen-fg-muted">{t(`region.${region}`)}</span>
        <span className="font-display text-2xl leading-tight font-semibold tabular-nums">
          {seg.leanG === null ? "—" : format(mass, seg.leanG, unit, locale)}
        </span>
        <span className="text-xs tabular-nums text-sen-fg-muted">
          {g !== null && (
            <span className={g >= 0 ? "text-[var(--fit-good)]" : "text-[var(--fit-loss)]"}>
              {signed(formatNumber(Math.abs(toDisplay(mass, g, unit)), locale), g)}{" "}
            </span>
          )}
          {seg.leanImbalanceX10 !== null &&
            `(${signed(formatNumber(Math.abs(seg.leanImbalanceX10) / 10, locale), seg.leanImbalanceX10)}%) `}
          {seg.fatG !== null &&
            t("scanDetail.regionFat", { fat: format(mass, seg.fatG, unit, locale) })}
          {seg.fatG !== null && !seg.fatVerified && ` (${t("scanDetail.unverified")})`}
        </span>
      </div>
    );
  };

  const ghost =
    "inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-zinc-700 px-3.5 text-sen-sm font-medium no-underline hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fit-lime)]";

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <Hero labelledBy="scan-title">
        <nav aria-label={t("scanDetail.breadcrumb")}>
          <ol className="flex flex-wrap items-center gap-1.5 text-sen-sm text-[var(--fit-hero-muted)]">
            <li className="hidden items-center gap-1.5 md:flex">
              <Link to="/" className="text-[var(--fit-hero-muted)] no-underline hover:underline">
                {t("nav.metrics")}
              </Link>
              <ChevronRightIcon aria-hidden="true" className="size-3.5" />
            </li>
            <li className="flex items-center gap-1.5">
              <Link
                to="/body/scans"
                className="-ml-1 inline-flex min-h-11 items-center gap-1 text-[var(--fit-lime)] no-underline hover:underline md:ml-0 md:min-h-0 md:text-[var(--fit-hero-muted)]"
              >
                <ChevronLeftIcon aria-hidden="true" className="size-4 md:hidden" />
                {t("scans.heading")}
              </Link>
              <ChevronRightIcon aria-hidden="true" className="hidden size-3.5 md:block" />
            </li>
            <li aria-current="page" className="hidden text-white md:block">
              {formatDate(scan.measuredAt, locale)}
            </li>
          </ol>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <Eyebrow>
              {t("scanDetail.eyebrow", { time: formatClockTime(scan.measuredAt, locale) })}
            </Eyebrow>
            <h1
              id="scan-title"
              className="font-display text-[2.375rem] leading-none font-bold md:text-[3.25rem]"
            >
              {formatDate(scan.measuredAt, locale)}
            </h1>
            {conditions.length > 0 && (
              <ul
                aria-label={t("scanDetail.conditions")}
                className="flex max-w-2xl flex-wrap gap-1.5"
              >
                {conditions.map(([icon, text]) => (
                  <ConditionChip key={text} icon={icon}>
                    {text}
                  </ConditionChip>
                ))}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {earlier && (
              <Link
                to="/body/scans/$scanId"
                params={{ scanId: earlier.id }}
                aria-label={`${t("scanDetail.earlier")}: ${formatDate(earlier.measuredAt, locale)}`}
                className="inline-flex min-h-11 items-center gap-1 px-2 text-sen-sm text-[var(--fit-lime)] no-underline hover:underline"
              >
                <ChevronLeftIcon aria-hidden="true" className="size-4" />
                {shortDate(earlier.measuredAt, locale)}
              </Link>
            )}
            {later && (
              <Link
                to="/body/scans/$scanId"
                params={{ scanId: later.id }}
                aria-label={`${t("scanDetail.later")}: ${formatDate(later.measuredAt, locale)}`}
                className="inline-flex min-h-11 items-center gap-1 px-2 text-sen-sm text-[var(--fit-lime)] no-underline hover:underline"
              >
                {shortDate(later.measuredAt, locale)}
                <ChevronRightIcon aria-hidden="true" className="size-4" />
              </Link>
            )}
            <Link
              to="/body/scans/$scanId/edit"
              params={{ scanId: scan.id }}
              className={`${ghost} text-white`}
            >
              <PencilIcon aria-hidden="true" className="size-4" />
              {t("scanDetail.edit")}
            </Link>
            <button
              type="button"
              onClick={() => {
                setConfirming(true);
              }}
              className={`${ghost} cursor-pointer bg-transparent text-orange-300`}
            >
              <Trash2Icon aria-hidden="true" className="size-4" />
              {t("scanDetail.delete")}
            </button>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 @xl:grid-cols-4 @xl:gap-6 @5xl:max-w-[calc(100%-18rem)]">
          {HERO_STATS.map(({ key, icon, tone }) => {
            const now = scan[key];
            if (now === null) return null;
            const field = scanField(key);
            const then = earlier?.[key] ?? null;
            const diff = then === null ? null : now - then;
            return (
              <HeroStat
                key={key}
                icon={icon}
                label={t(field.label)}
                value={format(field, now, unit, locale)}
                change={
                  diff === null || !earlier
                    ? undefined
                    : t("scanDetail.since", {
                        change: changeText(field, diff, unit, locale, t),
                        date: shortDate(earlier.measuredAt, locale),
                      })
                }
                tone={diff === null ? "neutral" : tone(diff)}
              />
            );
          })}
        </dl>
      </Hero>

      {confirming && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--fit-line)] bg-[var(--fit-card)] p-4">
          <p>{t("scanDetail.deleteConfirm")}</p>
          <div className="flex gap-2">
            <Button
              onClick={() => {
                // The page unmounts once the report is gone; navigate after the write.
                remove.mutateAsync(scan.id).then(
                  () => void navigate({ to: "/body/scans" }),
                  () => undefined,
                );
              }}
            >
              {t("scanDetail.delete")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setConfirming(false);
              }}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start xl:gap-6">
        {ranges.length > 0 && (
          <Card
            id="scan-ranges"
            icon={GaugeIcon}
            title={t("scanDetail.ranges")}
            className="lg:flex-[7_1_0%]"
          >
            <div className="flex flex-wrap gap-4 text-sen-sm text-sen-fg-muted">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-4 rounded-sen-full bg-[var(--fit-band)]" />
                {t("metrics.band")}
              </span>
              {earlier && (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block size-2.5 rounded-sen-full bg-sen-fg-muted" />
                  {t("metrics.earlier", { date: formatDate(earlier.measuredAt, locale) })}
                </span>
              )}
            </div>
            <RangeTracks rows={ranges} />
          </Card>
        )}

        <Card
          id="compare-title"
          icon={GitCompareArrowsIcon}
          title={t("scanDetail.compare")}
          className="lg:flex-[5_1_0%]"
        >
          {!other ? (
            <p className="text-sen-fg-muted">{t("scanDetail.noCompare")}</p>
          ) : (
            <>
              <Select
                label={t("scanDetail.compare")}
                value={other.id}
                onChange={(key) => {
                  setCompareId(String(key));
                }}
              >
                {others.map((s) => (
                  <SelectItem key={s.id} id={s.id}>
                    {formatDate(s.measuredAt, locale)}
                  </SelectItem>
                ))}
              </Select>
              {issues.length > 0 ? (
                <div
                  role="note"
                  className="rounded-sen-md bg-[var(--fit-warn-bg)] p-3 text-sen-sm text-[var(--fit-warn-text)]"
                >
                  <p className="font-semibold">{t("scanDetail.notComparable")}</p>
                  <ul className="list-disc pl-5">
                    {issues.map((issue) => (
                      <li key={issue}>{t(`scanDetail.issue.${issue}`)}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="flex items-start gap-1.5 text-sen-sm text-[var(--fit-good)]">
                  <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  {t("scanDetail.comparable")}
                </p>
              )}
              {change && (
                <div role="status" className="rounded-sen-md bg-sen-surface p-3">
                  <p className="font-semibold">
                    {t("scanDetail.change", {
                      weight: deltaText(change.weightG),
                      fat: deltaText(change.fatG),
                      lean: deltaText(change.leanG),
                    })}
                  </p>
                  {change.fatShare !== null && change.fatShare >= 0 && change.fatShare <= 1 && (
                    <p className="text-sen-sm">
                      {t("scanDetail.fatShare", { share: Math.round(change.fatShare * 100) })}
                    </p>
                  )}
                </div>
              )}
              {pair && (
                <table className="w-full text-left text-sen-sm tabular-nums">
                  <thead>
                    <tr className="text-xs text-sen-fg-muted">
                      <th scope="col" className="pb-1.5 font-medium">
                        <span className="sr-only">{t("scanDetail.all")}</span>
                      </th>
                      <th scope="col" className="pb-1.5 text-right font-medium">
                        {shortDate(pair[0].measuredAt, locale)}
                      </th>
                      <th scope="col" className="pb-1.5 text-right font-medium">
                        {shortDate(pair[1].measuredAt, locale)}
                      </th>
                      <th scope="col" className="pb-1.5 text-right font-medium">
                        {t("scanDetail.delta")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {SCAN_FIELDS.filter((f) => COMPARED.includes(f.key)).map((field) => {
                      const a = pair[0][field.key];
                      const b = pair[1][field.key];
                      if (a === null || b === null) return null;
                      return (
                        <tr key={field.key} className="border-t border-[var(--fit-line)]">
                          <th scope="row" className="py-2 font-normal">
                            {t(field.label)}
                          </th>
                          <td className="py-2 text-right text-sen-fg-muted">
                            {format(field, a, unit, locale)}
                          </td>
                          <td className="py-2 text-right">{format(field, b, unit, locale)}</td>
                          <td className="py-2 text-right font-medium">
                            {signed(format(field, Math.abs(b - a), unit, locale), b - a)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </>
          )}
        </Card>
      </div>

      {(scan.segments.length > 0 ||
        energy.length > 0 ||
        station.length > 0 ||
        goals.length > 0) && (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start xl:gap-6">
          {scan.segments.length > 0 && (
            <Card
              id="regions-title"
              icon={PersonStandingIcon}
              tone="muscle"
              title={t("scanDetail.regions")}
              className="lg:flex-[5_1_0%]"
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                <div className="flex flex-col gap-12">
                  {regionLabel("right_arm", "items-end text-right")}
                  {regionLabel("right_leg", "items-end text-right")}
                </div>
                <div className="flex flex-col items-center gap-1.5">
                  <BodyFigure gains={gains} label={t("scanDetail.figure")} />
                  {regionLabel("trunk", "items-center text-center")}
                </div>
                <div className="flex flex-col gap-12">
                  {regionLabel("left_arm", "")}
                  {regionLabel("left_leg", "")}
                </div>
              </div>
              <p className="text-sen-sm text-sen-fg-muted">
                {earlier
                  ? t("scanDetail.regionNote", { date: shortDate(earlier.measuredAt, locale) })
                  : t("scanDetail.regionNoteOne")}
              </p>
            </Card>
          )}
          {(energy.length > 0 || station.length > 0) && (
            <div className="flex min-w-0 flex-col gap-4 lg:flex-[4_1_0%] xl:gap-6">
              {energy.length > 0 && (
                <Card id="scan-energy" icon={ZapIcon} tone="lime" title={t("scanDetail.energy")}>
                  <Facts items={energy} />
                </Card>
              )}
              {station.length > 0 && (
                <Card
                  id="scan-bp"
                  icon={HeartPulseIcon}
                  tone="heart"
                  title={t("scanDetail.stationBp")}
                >
                  <Facts
                    items={station.map(
                      (r) =>
                        [
                          HeartPulseIcon,
                          "heart",
                          r.pulse === null
                            ? formatClockTime(r.measuredAt, locale)
                            : t("scanDetail.pulse", { pulse: r.pulse }),
                          `${String(r.systolic)}/${String(r.diastolic)} mmHg`,
                        ] as const,
                    )}
                  />
                </Card>
              )}
            </div>
          )}
          {goals.length > 0 && (
            <Card
              id="scan-goal"
              icon={TargetIcon}
              tone="lime"
              title={t("scanDetail.goal")}
              className="lg:flex-[3_1_0%]"
            >
              <dl className="grid grid-cols-2 gap-3">
                {goals.map(([label, text]) => (
                  <div key={label} className="flex flex-col">
                    <dt className="text-xs text-sen-fg-muted">{label}</dt>
                    <dd className="font-display text-xl font-semibold tabular-nums">{text}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-sen-sm text-sen-fg-muted">{t("scanDetail.goalNote")}</p>
            </Card>
          )}
        </div>
      )}

      <Card id="scan-all" icon={ListIcon} title={t("scanDetail.all")}>
        <table className="w-full text-left text-sen-sm">
          <caption className="sr-only">{t("scanDetail.all")}</caption>
          {(["basic", "composition", "energy", "goal"] as const).map((group) => {
            const fields = SCAN_FIELDS.filter((f) => f.group === group && scan[f.key] !== null);
            if (fields.length === 0) return null;
            const [GroupIcon] = GROUP_ICON[group];
            return (
              <tbody key={group}>
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={3}
                    className="pt-4 pb-1.5 text-xs font-semibold text-sen-fg-muted"
                  >
                    <span className="flex items-center gap-1.5">
                      <GroupIcon aria-hidden="true" className="size-3.5" />
                      {t(`scanDetail.group.${group}`)}
                    </span>
                  </th>
                </tr>
                {fields.map((field) => {
                  const v = scan[field.key];
                  if (v === null) return null;
                  const range = scan.ranges?.[field.key];
                  const status = rangeStatus(v, range);
                  return (
                    <tr key={field.key} className="border-t border-[var(--fit-line)]">
                      <th scope="row" className="py-2 pr-2 font-normal text-sen-fg-muted">
                        {t(field.label)}
                      </th>
                      <td className="py-2 pr-2 text-right font-medium tabular-nums">
                        {format(field, v, unit, locale)}
                      </td>
                      <td className="py-2 text-right">
                        {status && (
                          <span
                            className={
                              status === "normal"
                                ? "text-sen-fg-muted"
                                : "font-semibold text-sen-danger"
                            }
                          >
                            {t(`scanDetail.status.${status}`)}
                          </span>
                        )}
                        {range && (
                          <span className="block text-sen-fg-muted">
                            {t("scanDetail.range", {
                              low:
                                range.low === undefined
                                  ? ""
                                  : format(field, range.low, unit, locale),
                              high:
                                range.high === undefined
                                  ? ""
                                  : format(field, range.high, unit, locale),
                            })}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
        {scan.bodyType && <p className="text-sen-sm text-sen-fg-muted">{scan.bodyType}</p>}
        {scan.note && <p className="text-sen-sm">{scan.note}</p>}
      </Card>
    </div>
  );
}
