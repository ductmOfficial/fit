import { DEFAULT_SETTINGS } from "@fit/db";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";

import { useSettings, useWorkoutSummaries } from "../db/queries";
import { useT } from "../i18n/translate";
import { formatDate, formatDay, formatVolume, minutesBetween } from "../lib/format";
import { usePreferences } from "../lib/preferences";
import { groupByWeek } from "../lib/week";

export function HistoryPage() {
  const t = useT();
  const { locale } = usePreferences();
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const workouts = useWorkoutSummaries();

  return (
    <section aria-labelledby="history-title" className="flex flex-col gap-4">
      <h1 id="history-title" className="text-2xl font-semibold">
        {t("history.title")}
      </h1>
      {workouts.isPending && <p role="status">{t("library.loading")}</p>}
      {workouts.isSuccess && workouts.data.length === 0 && (
        <p className="text-sen-fg-muted">{t("history.empty")}</p>
      )}
      {groupByWeek(workouts.data ?? [], (w) => w.startedAt).map((group) => (
        <section key={group.weekStart.toISOString()} className="flex flex-col gap-2">
          <h2 className="text-sen-sm font-semibold text-sen-fg-muted uppercase">
            {t("history.week", { date: formatDate(group.weekStart, locale) })}
          </h2>
          <ul className="divide-y divide-sen-border-subtle rounded-sen-lg border border-sen-border-subtle">
            {group.items.map((w) => (
              <li key={w.id}>
                <Link
                  to="/history/$workoutId"
                  params={{ workoutId: w.id }}
                  className="flex items-center gap-3 px-4 py-3 no-underline hover:bg-sen-surface-hover"
                >
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">
                      {formatDay(w.startedAt, locale)} · {w.templateName ?? t("detail.title")}
                    </span>
                    <span className="text-sen-sm text-sen-fg-muted">
                      {t("history.summary", {
                        exercises: w.exerciseCount,
                        sets: w.setCount,
                        volume: formatVolume(w.volume, unit, locale),
                      })}{" "}
                      · {t("history.duration", { minutes: minutesBetween(w.startedAt, w.endedAt) })}
                    </span>
                  </div>
                  <ChevronRightIcon aria-hidden="true" className="size-5 text-sen-fg-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
