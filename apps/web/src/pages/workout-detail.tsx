import { recordsBeaten, rpeFromTenths, totalVolume } from "@fit/core";
import { DEFAULT_SETTINGS, discardWorkout } from "@fit/db";
import { Button } from "@ductmofficial/sen-ui";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { useDbMutation, useSettings, useTemplates, useWorkout } from "../db/queries";
import { useT } from "../i18n/translate";
import { exerciseName } from "../lib/exercise";
import {
  formatClockTime,
  formatDate,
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
        <h1 className="text-2xl font-semibold">{t("detail.title")}</h1>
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

  return (
    <section aria-labelledby="detail-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 id="detail-title" className="text-2xl font-semibold">
          {title}
        </h1>
        <p className="text-sen-sm text-sen-fg-muted">
          {t("detail.when", {
            date: formatDate(workout.startedAt, locale),
            start: formatClockTime(workout.startedAt, locale),
            end: formatClockTime(end, locale),
            minutes: minutesBetween(workout.startedAt, end),
          })}
        </p>
        <p className="text-sen-sm text-sen-fg-muted">
          {t("detail.totals", {
            sets: sets.filter((s) => s.kind === "working").length,
            volume: formatVolume(totalVolume(sets), unit, locale),
          })}
        </p>
      </div>
      {exercises.map((item) => (
        <article
          key={item.id}
          aria-labelledby={`detail-${item.id}`}
          className="flex flex-col gap-1 rounded-sen-lg border border-sen-border-subtle p-3"
        >
          <h2 id={`detail-${item.id}`} className="font-semibold">
            {exerciseName(item.exercise, locale)}
          </h2>
          <ol className="flex flex-col gap-0.5">
            {item.sets.map((set) => (
              <li key={set.id} className="flex gap-2 text-sen-md">
                <span className="tabular-nums">
                  {t("detail.set", { load: formatLoad(set.weightG, unit, locale), reps: set.reps })}
                </span>
                {set.rpeX10 !== null && (
                  <span className="text-sen-fg-muted">
                    {t("detail.rpe", { rpe: rpeFromTenths(set.rpeX10) })}
                  </span>
                )}
                {set.kind === "warmup" && (
                  <span className="text-sen-fg-muted">{t("detail.warmup")}</span>
                )}
                {recordsBeaten(set, item.recordsBefore).length > 0 && (
                  <span className="font-semibold text-sen-accent-text">🏆 {t("set.record")}</span>
                )}
              </li>
            ))}
          </ol>
        </article>
      ))}
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-sen-md border border-sen-border-subtle p-3">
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
      ) : (
        <Button
          variant="secondary"
          className="self-start"
          onClick={() => {
            setConfirming(true);
          }}
        >
          {t("detail.delete")}
        </Button>
      )}
    </section>
  );
}
