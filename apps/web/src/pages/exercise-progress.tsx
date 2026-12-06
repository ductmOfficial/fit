import { recordsOf, sessionStats } from "@fit/core";
import { DEFAULT_SETTINGS } from "@fit/db";
import { Link, getRouteApi } from "@tanstack/react-router";
import {
  CalendarDaysIcon,
  ChartLineIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  GaugeIcon,
  HistoryIcon,
  TrophyIcon,
  WeightIcon,
} from "lucide-react";

import {
  Card,
  DateTile,
  Eyebrow,
  Hero,
  HERO_BACK,
  HERO_STATS,
  HeroStat,
  PageTitle,
} from "../components/fitness";
import { CARD } from "../components/metrics";
import { LineChart } from "../components/line-chart";
import { useExerciseProgress, useSettings } from "../db/queries";
import { useT } from "../i18n/translate";
import { exerciseName } from "../lib/exercise";
import { formatDate, formatDay, formatLoad, formatVolume } from "../lib/format";
import { usePreferences } from "../lib/preferences";

const route = getRouteApi("/library/$exerciseId");

export function ExerciseProgressPage() {
  const t = useT();
  const { locale } = usePreferences();
  const { exerciseId } = route.useParams();
  const progress = useExerciseProgress(exerciseId);
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;

  if (progress.isPending) return <p role="status">{t("library.loading")}</p>;
  if (progress.isError || progress.data === null) {
    return (
      <section className="flex flex-col gap-3">
        <PageTitle title={t("library.title")} />
        <p role="alert">{t("progress.notFound")}</p>
        <Link to="/library" className="text-sen-accent-text underline">
          {t("library.title")}
        </Link>
      </section>
    );
  }

  const { exercise, sessions } = progress.data;
  const name = exerciseName(exercise, locale);
  const records = recordsOf(sessions.map((s) => s.sets));
  const stats = sessions.map((s) => ({ date: s.startedAt, ...sessionStats(s.sets) }));
  const oneRepMax = stats.flatMap((s) =>
    s.oneRepMaxG === null ? [] : [{ date: s.date, value: s.oneRepMaxG }],
  );
  const volume = stats.filter((s) => s.volume > 0).map((s) => ({ date: s.date, value: s.volume }));
  const load = (g: number) => formatLoad(Math.max(0, Math.round(g)), unit, locale);
  const best = (g: number | null) => (g === null ? t("progress.none") : load(g));

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <Hero labelledBy="progress-title">
        <Link to="/library" className={`${HERO_BACK} self-start`}>
          <ChevronLeftIcon aria-hidden="true" className="size-4" />
          {t("library.title")}
        </Link>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow>
            {t(`equipment.${exercise.equipment}`)} · {t(`muscle.${exercise.muscleGroup}`)}
          </Eyebrow>
          <h1
            id="progress-title"
            className="font-display text-[2.375rem] leading-none font-bold md:text-[3.25rem]"
          >
            {name}
          </h1>
        </div>
        {sessions.length > 0 && (
          <dl aria-label={t("progress.records")} className={HERO_STATS}>
            <HeroStat
              icon={WeightIcon}
              label={t("progress.heaviest")}
              value={best(records.heaviestG)}
            />
            <HeroStat
              icon={TrophyIcon}
              label={t("progress.oneRepMax")}
              value={best(records.bestOneRepMaxG)}
            />
            <HeroStat
              icon={GaugeIcon}
              label={t("progress.sessionVolume")}
              value={
                records.bestSessionVolume === null
                  ? t("progress.none")
                  : formatVolume(records.bestSessionVolume, unit, locale)
              }
            />
            <HeroStat
              icon={CalendarDaysIcon}
              label={t("progress.sessionCount")}
              value={String(sessions.length)}
            />
          </dl>
        )}
      </Hero>

      {sessions.length === 0 ? (
        <p className={`p-4 text-sen-fg-muted ${CARD}`}>{t("progress.noSessions")}</p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {oneRepMax.length > 0 && (
              <Card
                id="one-rep-max-title"
                icon={TrophyIcon}
                tone="lime"
                title={t("progress.oneRepMaxChart")}
              >
                <LineChart
                  label={t("progress.oneRepMaxChart")}
                  points={oneRepMax}
                  formatValue={load}
                  formatDate={(d) => formatDate(d, locale)}
                  valueHeading={t("progress.oneRepMax")}
                />
                <p className="text-sen-sm text-sen-fg-muted">{t("progress.oneRepMaxNote")}</p>
              </Card>
            )}
            {volume.length > 0 && (
              <Card
                id="volume-title"
                icon={ChartLineIcon}
                tone="muscle"
                title={t("progress.volumeChart")}
              >
                <LineChart
                  label={t("progress.volumeChart")}
                  points={volume}
                  formatValue={(v) => formatVolume(Math.max(0, v), unit, locale)}
                  formatDate={(d) => formatDate(d, locale)}
                  valueHeading={t("progress.sessionVolume")}
                />
              </Card>
            )}
          </div>

          <section aria-labelledby="sessions-title" className={`overflow-hidden ${CARD}`}>
            <div className="flex min-h-11 items-center gap-2.5 border-b border-[var(--fit-line)] px-4 py-3 md:px-5">
              <HistoryIcon aria-hidden="true" className="size-5 text-sen-fg-muted" />
              <h2 id="sessions-title" className="font-semibold">
                {t("progress.sessions")}
              </h2>
            </div>
            <ul className="divide-y divide-[var(--fit-line)]">
              {[...sessions].reverse().map((s) => (
                <li key={s.workoutId}>
                  <Link
                    to="/history/$workoutId"
                    params={{ workoutId: s.workoutId }}
                    className="flex items-center gap-3 px-4 py-3 text-sen-fg no-underline hover:bg-[var(--fit-row-hover)] md:px-5"
                  >
                    <DateTile date={s.startedAt} locale={locale} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-semibold">{formatDay(s.startedAt, locale)}</span>
                      <span className="text-sen-sm text-sen-fg-muted tabular-nums">
                        {s.sets
                          .filter((set) => set.kind === "working")
                          .map((set) => `${load(set.weightG)} × ${String(set.reps)}`)
                          .join(", ")}
                      </span>
                    </span>
                    <ChevronRightIcon aria-hidden="true" className="size-5 text-sen-fg-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
