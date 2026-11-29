import { recordsOf, sessionStats } from "@fit/core";
import { DEFAULT_SETTINGS } from "@fit/db";
import { Link, getRouteApi } from "@tanstack/react-router";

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
        <h1 className="text-2xl font-semibold">{t("library.title")}</h1>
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
  const tiles = [
    { label: t("progress.heaviest"), value: records.heaviestG },
    { label: t("progress.oneRepMax"), value: records.bestOneRepMaxG },
  ];

  return (
    <section aria-labelledby="progress-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 id="progress-title" className="text-2xl font-semibold">
          {name}
        </h1>
        <p className="text-sen-sm text-sen-fg-muted">
          {t(`equipment.${exercise.equipment}`)} · {t(`muscle.${exercise.muscleGroup}`)}
        </p>
      </div>

      {sessions.length === 0 ? (
        <p className="text-sen-fg-muted">{t("progress.noSessions")}</p>
      ) : (
        <>
          <section aria-labelledby="records-title" className="flex flex-col gap-2">
            <h2 id="records-title" className="text-lg font-semibold">
              {t("progress.records")}
            </h2>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {tiles.map((tile) => (
                <div
                  key={tile.label}
                  className="rounded-sen-lg border border-sen-border-subtle p-3"
                >
                  <dt className="text-sen-sm text-sen-fg-muted">{tile.label}</dt>
                  <dd className="text-xl font-semibold tabular-nums">
                    {tile.value === null ? t("progress.none") : load(tile.value)}
                  </dd>
                </div>
              ))}
              <div className="rounded-sen-lg border border-sen-border-subtle p-3">
                <dt className="text-sen-sm text-sen-fg-muted">{t("progress.sessionVolume")}</dt>
                <dd className="text-xl font-semibold tabular-nums">
                  {records.bestSessionVolume === null
                    ? t("progress.none")
                    : formatVolume(records.bestSessionVolume, unit, locale)}
                </dd>
              </div>
            </dl>
          </section>

          {oneRepMax.length > 0 && (
            <section aria-labelledby="one-rep-max-title" className="flex flex-col gap-1">
              <h2 id="one-rep-max-title" className="text-lg font-semibold">
                {t("progress.oneRepMaxChart")}
              </h2>
              <p className="text-sen-sm text-sen-fg-muted">{t("progress.oneRepMaxNote")}</p>
              <LineChart
                label={t("progress.oneRepMaxChart")}
                points={oneRepMax}
                formatValue={load}
                formatDate={(d) => formatDate(d, locale)}
                valueHeading={t("progress.oneRepMax")}
              />
            </section>
          )}

          {volume.length > 0 && (
            <section aria-labelledby="volume-title" className="flex flex-col gap-1">
              <h2 id="volume-title" className="text-lg font-semibold">
                {t("progress.volumeChart")}
              </h2>
              <LineChart
                label={t("progress.volumeChart")}
                points={volume}
                formatValue={(v) => formatVolume(Math.max(0, v), unit, locale)}
                formatDate={(d) => formatDate(d, locale)}
                valueHeading={t("progress.sessionVolume")}
              />
            </section>
          )}

          <section aria-labelledby="sessions-title" className="flex flex-col gap-2">
            <h2 id="sessions-title" className="text-lg font-semibold">
              {t("progress.sessions")}
            </h2>
            <ul className="divide-y divide-sen-border-subtle rounded-sen-lg border border-sen-border-subtle">
              {[...sessions].reverse().map((s) => (
                <li key={s.workoutId}>
                  <Link
                    to="/history/$workoutId"
                    params={{ workoutId: s.workoutId }}
                    className="flex flex-col px-4 py-3 no-underline hover:bg-sen-surface-hover"
                  >
                    <span className="font-medium">{formatDay(s.startedAt, locale)}</span>
                    <span className="text-sen-sm text-sen-fg-muted">
                      {s.sets
                        .filter((set) => set.kind === "working")
                        .map((set) => `${load(set.weightG)} × ${String(set.reps)}`)
                        .join(", ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </section>
  );
}
