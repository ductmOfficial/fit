import { REGIONS, leanChanges, weeklyRegionSets } from "@fit/core";
import { DEFAULT_SETTINGS, type Scan } from "@fit/db";

import { BodyNav } from "../components/body-nav";
import { useRegionSets, useScans, useSettings } from "../db/queries";
import { useT } from "../i18n/translate";
import { formatDate, formatLoad, formatNumber } from "../lib/format";
import { usePreferences } from "../lib/preferences";
import { useNow } from "../lib/use-now";

/** Per-side lean values of a report, keyed by region name. */
function leanBySide(scan: Scan): Record<string, number | null> {
  return Object.fromEntries(scan.segments.map((s) => [s.region, s.leanG]));
}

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
    <section aria-labelledby="regions-title" className="flex flex-col gap-5">
      <BodyNav />
      <div className="flex flex-col gap-1">
        <h1 id="regions-title" className="text-2xl font-semibold">
          {t("regions.title")}
        </h1>
        <p className="text-sen-sm text-sen-fg-muted">{t("regions.intro")}</p>
      </div>

      <section aria-labelledby="last-week-title" className="flex flex-col gap-2">
        <h2 id="last-week-title" className="text-lg font-semibold">
          {t("regions.lastWeek")}
        </h2>
        {sets.isSuccess && !lastWeek && <p className="text-sen-fg-muted">{t("regions.noSets")}</p>}
        {lastWeek && (
          <dl className="grid grid-cols-3 gap-2">
            {REGIONS.map((region) => (
              <div key={region} className="rounded-sen-lg border border-sen-border-subtle p-3">
                <dt className="text-sen-sm text-sen-fg-muted">{t(`regions.region.${region}`)}</dt>
                <dd className="text-xl font-semibold tabular-nums">
                  {formatNumber(lastWeek[region], locale)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {scans.isPending && <p role="status">{t("library.loading")}</p>}
      {scans.isSuccess && intervals.length === 0 && (
        <p className="text-sen-fg-muted">{t("regions.needReports")}</p>
      )}
      {[...intervals].reverse().map(({ from, to, lean, sets: perWeek }) => {
        const title = t("regions.interval", {
          from: formatDate(from.measuredAt, locale),
          to: formatDate(to.measuredAt, locale),
        });
        return (
          <section key={to.id} aria-label={title} className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{title}</h2>
            <table className="w-full text-left text-sen-sm">
              <thead>
                <tr>
                  <th scope="col" className="py-1 font-semibold">
                    {t("regions.region")}
                  </th>
                  <th scope="col" className="py-1 text-right font-semibold">
                    {t("regions.lean")}
                  </th>
                  <th scope="col" className="py-1 text-right font-semibold">
                    {t("regions.sets")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {lean.map((change) => (
                  <tr key={change.region} className="border-t border-sen-border-subtle">
                    <th scope="row" className="py-1 font-normal">
                      {t(`regions.region.${change.region}`)}
                    </th>
                    <td
                      className={`py-1 text-right tabular-nums ${change.noise ? "text-sen-fg-muted" : "font-semibold"}`}
                    >
                      {change.noise
                        ? t("regions.noChange", { change: signedLoad(change.changeG) })
                        : signedLoad(change.changeG)}
                    </td>
                    <td className="py-1 text-right tabular-nums">
                      {perWeek ? formatNumber(perWeek[change.region], locale) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!perWeek && <p className="text-sen-sm text-sen-fg-muted">{t("regions.noTraining")}</p>}
          </section>
        );
      })}
      {intervals.length > 0 && (
        <p className="text-sen-sm text-sen-fg-muted">{t("regions.noise")}</p>
      )}
    </section>
  );
}
