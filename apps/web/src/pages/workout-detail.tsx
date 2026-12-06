import { rpeFromTenths, sessionRecords, totalVolume } from "@fit/core";
import { DEFAULT_SETTINGS, discardWorkout } from "@fit/db";
import { Button } from "@ductmofficial/sen-ui";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import {
  ChevronLeftIcon,
  DumbbellIcon,
  ListOrderedIcon,
  TimerIcon,
  Trash2Icon,
  TrophyIcon,
  WeightIcon,
} from "lucide-react";
import { useState } from "react";

import {
  Eyebrow,
  Hero,
  HERO_BACK,
  HERO_GHOST,
  HERO_STATS,
  HeroStat,
  IconTile,
  PageTitle,
} from "../components/fitness";
import { CARD } from "../components/metrics";
import { useDbMutation, useSettings, useTemplates, useWorkout } from "../db/queries";
import { useT } from "../i18n/translate";
import { exerciseName } from "../lib/exercise";
import {
  formatClockTime,
  formatDate,
  formatDay,
  formatLoad,
  formatVolume,
  minutesBetween,
} from "../lib/format";
import { usePreferences } from "../lib/preferences";

const route = getRouteApi("/history/$workoutId");

export function WorkoutDetailPage() {
  const t = useT();
  const { locale } = usePreferences();
  const navigate = useNavigate();
  const { workoutId } = route.useParams();
  const found = useWorkout(workoutId);
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const templates = useTemplates();
  const [confirming, setConfirming] = useState(false);
  const remove = useDbMutation(async (db, id: string) => {
    await discardWorkout(db, id);
  });

  if (found.isPending) return <p role="status">{t("library.loading")}</p>;
  if (found.isError || found.data === null) {
    return (
      <section className="flex flex-col gap-3">
        <PageTitle title={t("detail.title")} />
        <p role="alert">{t("detail.notFound")}</p>
        <Link to="/history" className="text-sen-accent-text underline">
          {t("detail.backToHistory")}
        </Link>
      </section>
    );
  }

  const { workout, exercises } = found.data;
  const end = workout.endedAt ?? workout.startedAt;
  const sets = exercises.flatMap((e) => e.sets);
  const title =
    templates.data?.find((tpl) => tpl.id === workout.templateId)?.name ?? t("detail.title");

  // A repeat of a new best within the workout is not a second record.
  const recordSets = new Map(
    exercises.map((item) => [item.id, sessionRecords(item.sets, item.recordsBefore)]),
  );
  const records = [...recordSets.values()].reduce((count, found) => count + found.size, 0);
  const minutes = minutesBetween(workout.startedAt, end);

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <Hero labelledBy="detail-title">
        <Link to="/history" className={`${HERO_BACK} self-start`}>
          <ChevronLeftIcon aria-hidden="true" className="size-4" />
          {t("history.title")}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Eyebrow>{t("detail.eyebrow", { date: formatDay(workout.startedAt, locale) })}</Eyebrow>
            <h1
              id="detail-title"
              className="font-display text-[2.375rem] leading-none font-bold md:text-[3.25rem]"
            >
              {title}
            </h1>
            <p className="text-sen-sm text-[var(--fit-hero-muted)]">
              {t("detail.when", {
                date: formatDate(workout.startedAt, locale),
                start: formatClockTime(workout.startedAt, locale),
                end: formatClockTime(end, locale),
                minutes,
              })}
            </p>
          </div>
          {!confirming && (
            <button
              type="button"
              className={`${HERO_GHOST} cursor-pointer bg-transparent text-orange-300`}
              onClick={() => {
                setConfirming(true);
              }}
            >
              <Trash2Icon aria-hidden="true" className="size-4" />
              {t("detail.delete")}
            </button>
          )}
        </div>
        <dl className={HERO_STATS}>
          <HeroStat
            icon={TimerIcon}
            label={t("detail.length")}
            value={t("history.duration", { minutes })}
          />
          <HeroStat
            icon={ListOrderedIcon}
            label={t("detail.workingSets")}
            value={String(sets.filter((s) => s.kind === "working").length)}
          />
          <HeroStat
            icon={WeightIcon}
            label={t("detail.volume")}
            value={formatVolume(totalVolume(sets), unit, locale)}
          />
          <HeroStat icon={TrophyIcon} label={t("detail.records")} value={String(records)} />
        </dl>
      </Hero>
      {confirming && (
        <div className={`flex flex-col gap-3 p-4 ${CARD}`}>
          <p>{t("detail.deleteConfirm")}</p>
          <div className="flex gap-2">
            <Button
              onClick={() => {
                // This page unmounts once the workout is gone; navigate after the write.
                remove.mutateAsync(workout.id).then(
                  () => void navigate({ to: "/history" }),
                  () => undefined,
                );
              }}
            >
              {t("detail.delete")}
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
      <div className="grid gap-4 md:grid-cols-2">
        {exercises.map((item) => (
          <article key={item.id} aria-labelledby={`detail-${item.id}`} className={`p-4 ${CARD}`}>
            <h2
              id={`detail-${item.id}`}
              className="mb-2 flex min-h-11 items-center gap-2.5 font-semibold"
            >
              <IconTile icon={DumbbellIcon} tone="muscle" />
              {exerciseName(item.exercise, locale)}
            </h2>
            <ol className="flex flex-col divide-y divide-[var(--fit-line)]">
              {item.sets.map((set, index) => (
                <li
                  key={set.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sen-md"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex size-6 items-center justify-center rounded-full bg-sen-surface text-xs font-semibold text-sen-fg-muted"
                  >
                    {index + 1}
                  </span>
                  <span className="font-display text-lg font-semibold tabular-nums">
                    {t("detail.set", {
                      load: formatLoad(set.weightG, unit, locale),
                      reps: set.reps,
                    })}
                  </span>
                  {set.rpeX10 !== null && (
                    <span className="text-sen-sm text-sen-fg-muted">
                      {t("detail.rpe", { rpe: rpeFromTenths(set.rpeX10) })}
                    </span>
                  )}
                  {set.kind === "warmup" && (
                    <span className="rounded-sen-full bg-sen-surface px-2 py-0.5 text-xs text-sen-fg-muted">
                      {t("detail.warmup")}
                    </span>
                  )}
                  {recordSets.get(item.id)?.has(set) && (
                    <span className="inline-flex items-center gap-1 rounded-sen-full bg-[var(--fit-nav-active-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--fit-nav-active-fg)]">
                      <TrophyIcon aria-hidden="true" className="size-3.5" />
                      {t("set.record")}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>
    </div>
  );
}
