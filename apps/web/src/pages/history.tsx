import { DEFAULT_SETTINGS } from "@fit/db";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, DumbbellIcon, SparklesIcon, TimerIcon, WeightIcon } from "lucide-react";

import { DateTile, Eyebrow, Hero, HERO_GHOST, HERO_STATS_3, HeroStat } from "../components/fitness";
import { CARD } from "../components/metrics";
import { useSettings, useWorkoutSummaries } from "../db/queries";
import { useT } from "../i18n/translate";
import { formatDate, formatDay, formatVolume, minutesBetween } from "../lib/format";
import { usePreferences } from "../lib/preferences";
import { useNow } from "../lib/use-now";
import { groupByWeek } from "../lib/week";

const FOUR_WEEKS_MS = 28 * 86_400_000;

export function HistoryPage() {
  const t = useT();
  const { locale } = usePreferences();
  const now = useNow(60_000);
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const workouts = useWorkoutSummaries();
  const list = workouts.data ?? [];
  const first = list.at(-1);
  const recent = list.filter((w) => now.getTime() - w.startedAt.getTime() < FOUR_WEEKS_MS);
  const averageMinutes =
    list.length === 0
      ? 0
      : Math.round(
          list.reduce((sum, w) => sum + minutesBetween(w.startedAt, w.endedAt), 0) / list.length,
        );

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <Hero labelledBy="history-title">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow>{t("history.eyebrow")}</Eyebrow>
          <h1
            id="history-title"
            className="font-display text-[2.375rem] leading-none font-bold md:text-[3.25rem]"
          >
            {t("history.title")}
          </h1>
          {first && (
            <p className="text-sen-sm text-[var(--fit-hero-muted)]">
              {t("history.since", {
                count: list.length,
                date: formatDate(first.startedAt, locale),
              })}
            </p>
          )}
          {list.length > 0 && (
            <Link to="/review" className={`${HERO_GHOST} mt-2 self-start`}>
              <SparklesIcon aria-hidden="true" className="size-4" />
              {t("review.link")}
            </Link>
          )}
        </div>
        {list.length > 0 && (
          <dl className={HERO_STATS_3}>
            <HeroStat
              icon={DumbbellIcon}
              label={t("history.recent")}
              value={String(recent.length)}
            />
            <HeroStat
              icon={WeightIcon}
              label={t("history.recentVolume")}
              value={formatVolume(
                recent.reduce((sum, w) => sum + w.volume, 0),
                unit,
                locale,
              )}
            />
            <HeroStat
              icon={TimerIcon}
              label={t("history.averageLength")}
              value={t("history.duration", { minutes: averageMinutes })}
            />
          </dl>
        )}
      </Hero>
      {workouts.isPending && <p role="status">{t("library.loading")}</p>}
      {workouts.isSuccess && list.length === 0 && (
        <p className={`p-4 text-sen-fg-muted ${CARD}`}>{t("history.empty")}</p>
      )}
      {groupByWeek(list, (w) => w.startedAt).map((group) => {
        const id = `week-${String(group.weekStart.getTime())}`;
        return (
          <section key={id} aria-labelledby={id} className={`overflow-hidden ${CARD}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-[var(--fit-line)] px-4 py-3 md:px-5">
              <h2 id={id} className="font-semibold">
                {t("history.week", { date: formatDate(group.weekStart, locale) })}
              </h2>
              <p className="text-sen-sm text-sen-fg-muted tabular-nums">
                {t("history.weekTotals", {
                  count: group.items.length,
                  volume: formatVolume(
                    group.items.reduce((sum, w) => sum + w.volume, 0),
                    unit,
                    locale,
                  ),
                })}
              </p>
            </div>
            <ul className="divide-y divide-[var(--fit-line)]">
              {group.items.map((w) => (
                <li key={w.id}>
                  <Link
                    to="/history/$workoutId"
                    params={{ workoutId: w.id }}
                    className="flex items-center gap-3 px-4 py-3 text-sen-fg no-underline hover:bg-[var(--fit-row-hover)] md:px-5"
                  >
                    <DateTile date={w.startedAt} locale={locale} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="font-semibold">
                        {formatDay(w.startedAt, locale)} · {w.templateName ?? t("detail.title")}
                      </span>
                      <span className="text-sen-sm text-sen-fg-muted">
                        {t("history.summary", {
                          exercises: w.exerciseCount,
                          sets: w.setCount,
                          volume: formatVolume(w.volume, unit, locale),
                        })}{" "}
                        ·{" "}
                        {t("history.duration", { minutes: minutesBetween(w.startedAt, w.endedAt) })}
                      </span>
                    </div>
                    <ChevronRightIcon aria-hidden="true" className="size-5 text-sen-fg-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
