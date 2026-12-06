import { DEFAULT_SETTINGS, startWorkout } from "@fit/db";
import { Button } from "@ductmofficial/sen-ui";
import { Link, useNavigate } from "@tanstack/react-router";
import { CalendarCheckIcon, HistoryIcon, PlayIcon, WeightIcon } from "lucide-react";

import { Eyebrow, Hero, HERO_STATS_3, HeroStat, LIME_CTA } from "../components/fitness";
import { TemplateList } from "../components/template-list";
import {
  useActiveWorkout,
  useDbMutation,
  useSettings,
  useTemplates,
  useWorkoutSummaries,
} from "../db/queries";
import { useT } from "../i18n/translate";
import { isDemo } from "../lib/demo";
import { daysAgoText, formatClockTime, formatVolume } from "../lib/format";
import { usePreferences } from "../lib/preferences";
import { useNow } from "../lib/use-now";
import { startOfWeek } from "../lib/week";

export function TodayPage() {
  const t = useT();
  const { locale } = usePreferences();
  const navigate = useNavigate();
  const now = useNow(60_000);
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const active = useActiveWorkout();
  const templates = useTemplates();
  const workouts = useWorkoutSummaries();
  const start = useDbMutation(async (db, templateId: string | undefined) =>
    startWorkout(db, { templateId }),
  );
  const begin = (templateId?: string) => {
    start.mutate(templateId, { onSuccess: () => void navigate({ to: "/workout" }) });
  };
  const inProgress = active.data ?? null;
  const fresh = !isDemo() && templates.isSuccess && templates.data.length === 0 && !inProgress;

  const done = workouts.data ?? [];
  const weekStart = startOfWeek(now).getTime();
  const thisWeek = done.filter((w) => w.startedAt.getTime() >= weekStart);
  const last = done[0];
  const today = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(now);

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <Hero labelledBy="today-title">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow>{t("today.eyebrow", { date: today })}</Eyebrow>
          <h1
            id="today-title"
            className="font-display text-[2.375rem] leading-none font-bold md:text-[3.25rem]"
          >
            {t("today.title")}
          </h1>
          {inProgress ? (
            <p className="text-sen-sm text-[var(--fit-hero-muted)]">
              <span className="font-semibold text-white">{t("today.inProgress")}</span>
              {" · "}
              {t("today.startedAt", {
                time: formatClockTime(inProgress.workout.startedAt, locale),
              })}
            </p>
          ) : (
            <p className="text-sen-sm text-[var(--fit-hero-muted)]">{t("today.empty")}</p>
          )}
        </div>
        {workouts.isSuccess && (
          <dl className={HERO_STATS_3}>
            <HeroStat
              icon={CalendarCheckIcon}
              label={t("today.weekWorkouts")}
              value={String(thisWeek.length)}
            />
            <HeroStat
              icon={WeightIcon}
              label={t("today.weekVolume")}
              value={formatVolume(
                thisWeek.reduce((sum, w) => sum + w.volume, 0),
                unit,
                locale,
              )}
            />
            <HeroStat
              icon={HistoryIcon}
              label={t("today.lastWorkout")}
              value={last ? daysAgoText(last.startedAt, now, locale) : t("today.never")}
            />
          </dl>
        )}
        {inProgress ? (
          <Link to="/workout" className={`${LIME_CTA} min-h-12 self-stretch sm:self-start`}>
            <PlayIcon aria-hidden="true" className="size-5" />
            {t("today.resume")}
          </Link>
        ) : (
          <Button
            className="min-h-12 self-stretch font-bold sm:self-start"
            disabled={start.isPending || active.isPending}
            onClick={() => {
              begin();
            }}
          >
            <PlayIcon aria-hidden="true" className="size-5" />
            {t("today.startEmpty")}
          </Button>
        )}
      </Hero>
      {fresh && (
        <p className="text-sen-sm text-sen-fg-muted">
          {t("demo.invite")}{" "}
          {/* A full page load: the demo database is chosen when the app starts. */}
          <a href="/?demo" className="text-sen-accent-text underline">
            {t("demo.try")}
          </a>
        </p>
      )}
      <TemplateList
        actions={
          inProgress
            ? undefined
            : (templateId) => {
                const name = templates.data?.find((tpl) => tpl.id === templateId)?.name ?? "";
                return (
                  <Button
                    variant="secondary"
                    className="min-h-12"
                    disabled={start.isPending || active.isPending}
                    onClick={() => {
                      begin(templateId);
                    }}
                  >
                    <PlayIcon aria-hidden="true" className="size-5" />
                    {t("today.start", { name })}
                  </Button>
                );
              }
        }
      />
    </div>
  );
}
