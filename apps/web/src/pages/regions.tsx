import { REGIONS, leanChanges, weeklyRegionSets } from "@fit/core";
import { DEFAULT_SETTINGS, type Scan } from "@fit/db";

import {
  ArrowLeftRightIcon,
  BicepsFlexedIcon,
  FootprintsIcon,
  ShirtIcon,
  type LucideIcon,
} from "lucide-react";

import { BodyNav } from "../components/body-nav";
import { Card, Eyebrow, Hero, HERO_STATS_3, HeroStat } from "../components/fitness";
import { CARD } from "../components/metrics";
import { useRegionSets, useScans, useSettings } from "../db/queries";
import { useT } from "../i18n/translate";
import { formatDate, formatLoad, formatNumber } from "../lib/format";
import { usePreferences } from "../lib/preferences";
import { useNow } from "../lib/use-now";

/** Per-side lean values of a report, keyed by region name. */
function leanBySide(scan: Scan): Record<string, number | null> {
  return Object.fromEntries(scan.segments.map((s) => [s.region, s.leanG]));
}

const REGION_ICONS: Readonly<Record<(typeof REGIONS)[number], LucideIcon>> = {
  trunk: ShirtIcon,
  arms: BicepsFlexedIcon,
  legs: FootprintsIcon,
};

export function RegionsPage() {
  const t = useT();
  const { locale } = usePreferences();
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const scans = useScans();
  const sets = useRegionSets();
  const now = useNow(60_000);

  const withRegions = [...(scans.data ?? [])]
    .filter((s) => s.segments.some((g) => g.leanG !== null))
    .sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime());
  // Each report paired with the one before it.
  const intervals = withRegions.flatMap((to, i) => {
    const from = withRegions[i - 1];
    if (!from) return [];
    return [
      {
        from,
        to,
        lean: leanChanges(leanBySide(from), leanBySide(to)),
        sets: weeklyRegionSets(sets.data ?? [], from.measuredAt, to.measuredAt),
      },
    ];
  });
  const lastWeek = weeklyRegionSets(sets.data ?? [], new Date(now.getTime() - 7 * 86_400_000), now);
  const signedLoad = (g: number) =>
    `${g > 0 ? "+" : g < 0 ? "−" : "±"}${formatLoad(Math.abs(g), unit, locale)}`;

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <Hero labelledBy="regions-title">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow>{t("body.eyebrow")}</Eyebrow>
          <h1
            id="regions-title"
            className="font-display text-[2.375rem] leading-none font-bold md:text-[3.25rem]"
          >
            {t("regions.title")}
          </h1>
          <p className="max-w-xl text-sen-sm text-[var(--fit-hero-muted)]">{t("regions.intro")}</p>
        </div>
        <div className="flex flex-col gap-3">
          <h2 id="last-week-title" className="text-sen-sm font-semibold text-white">
            {t("regions.lastWeek")}
          </h2>
          {sets.isSuccess && !lastWeek && (
            <p className="text-sen-sm text-[var(--fit-hero-muted)]">{t("regions.noSets")}</p>
          )}
          {lastWeek && (
            <dl aria-labelledby="last-week-title" className={HERO_STATS_3}>
              {REGIONS.map((region) => (
                <HeroStat
                  key={region}
                  icon={REGION_ICONS[region]}
                  label={t(`regions.region.${region}`)}
                  value={formatNumber(lastWeek[region], locale)}
                />
              ))}
            </dl>
          )}
        </div>
      </Hero>
      <BodyNav />

      {scans.isPending && <p role="status">{t("library.loading")}</p>}
      {scans.isSuccess && intervals.length === 0 && (
        <p className={`p-4 text-sen-fg-muted ${CARD}`}>{t("regions.needReports")}</p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:gap-6">
        {[...intervals].reverse().map(({ from, to, lean, sets: perWeek }) => {
          const title = t("regions.interval", {
            from: formatDate(from.measuredAt, locale),
            to: formatDate(to.measuredAt, locale),
          });
          return (
            <Card
              key={to.id}
              id={`interval-${to.id}`}
              icon={ArrowLeftRightIcon}
              tone="muscle"
              title={title}
            >
              <table className="w-full text-left text-sen-sm">
                <thead>
                  <tr className="text-xs text-sen-fg-muted">
                    <th scope="col" className="py-1.5 font-medium">
                      {t("regions.region")}
                    </th>
                    <th scope="col" className="py-1.5 text-right font-medium">
                      {t("regions.lean")}
                    </th>
                    <th scope="col" className="py-1.5 text-right font-medium">
                      {t("regions.sets")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lean.map((change) => (
                    <tr key={change.region} className="border-t border-[var(--fit-line)]">
                      <th scope="row" className="py-2 font-normal">
                        {t(`regions.region.${change.region}`)}
                      </th>
                      <td
                        className={`py-2 text-right tabular-nums ${
                          change.noise
                            ? "text-sen-fg-muted"
                            : change.changeG > 0
                              ? "font-semibold text-[var(--fit-good)]"
                              : "font-semibold text-[var(--fit-loss)]"
                        }`}
                      >
                        {change.noise
                          ? t("regions.noChange", { change: signedLoad(change.changeG) })
                          : signedLoad(change.changeG)}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {perWeek ? formatNumber(perWeek[change.region], locale) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!perWeek && (
                <p className="text-sen-sm text-sen-fg-muted">{t("regions.noTraining")}</p>
              )}
            </Card>
          );
        })}
      </div>
      {intervals.length > 0 && (
        <p className="text-sen-sm text-sen-fg-muted">{t("regions.noise")}</p>
      )}
    </div>
  );
}
