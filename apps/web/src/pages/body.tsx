import { toGrams } from "@fit/core";
import { BODY_WEIGHT_RANGE_G, DEFAULT_SETTINGS, deleteBodyWeight, saveBodyWeight } from "@fit/db";
import { Button, TextField } from "@ductmofficial/sen-ui";
import {
  ChartLineIcon,
  ListIcon,
  ScaleIcon,
  TrendingUpIcon,
  XIcon,
  CalendarDaysIcon,
} from "lucide-react";
import { useState, type SubmitEvent } from "react";

import { BodyNav } from "../components/body-nav";
import { Card, Eyebrow, Hero, HERO_STATS_3, HeroStat } from "../components/fitness";
import { LineChart } from "../components/line-chart";
import { CARD } from "../components/metrics";
import { NumberInput } from "../components/number-input";
import { RemindersCard } from "../components/reminders-card";
import { useBodyWeights, useDbMutation, useSettings } from "../db/queries";
import { useT } from "../i18n/translate";
import { fromLocalDay, toLocalDay } from "../lib/day";
import { formatDate, formatLoad, parseDecimal } from "../lib/format";
import { usePreferences } from "../lib/preferences";

export function BodyPage() {
  const t = useT();
  const { locale } = usePreferences();
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const weights = useBodyWeights();
  const [today] = useState(() => toLocalDay(new Date()));
  const [day, setDay] = useState(today);
  const [weight, setWeight] = useState("");
  const [error, setError] = useState<{ day?: string; weight?: string }>({});
  const save = useDbMutation(async (db, input: { day: string; grams: number }) => {
    await saveBodyWeight(db, input.day, input.grams);
  });
  const remove = useDbMutation(async (db, measuredOn: string) => {
    await deleteBodyWeight(db, measuredOn);
  });

  const show = (grams: number) => formatLoad(grams, unit, locale);
  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = parseDecimal(weight);
    const grams = value === null ? null : toGrams(value, unit);
    const next = {
      day: /^\d{4}-\d{2}-\d{2}$/.test(day) ? undefined : t("body.invalidDate"),
      weight:
        grams === null || grams < BODY_WEIGHT_RANGE_G.min || grams > BODY_WEIGHT_RANGE_G.max
          ? t("body.invalid", {
              min: show(BODY_WEIGHT_RANGE_G.min),
              max: show(BODY_WEIGHT_RANGE_G.max),
            })
          : undefined,
    };
    setError(next);
    if (next.day || next.weight || grams === null) return;
    save.mutate(
      { day, grams },
      {
        onSuccess: () => {
          setWeight("");
        },
      },
    );
  };

  const entries = weights.data ?? [];
  const first = entries[0];
  const latest = entries.at(-1);
  const change = first && latest && entries.length > 1 ? latest.weightG - first.weightG : null;

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <Hero labelledBy="body-title">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow>{t("body.eyebrow")}</Eyebrow>
          <h1
            id="body-title"
            className="font-display text-[2.375rem] leading-none font-bold md:text-[3.25rem]"
          >
            {t("body.title")}
          </h1>
          <p className="text-sen-sm text-[var(--fit-hero-muted)]">{t("body.private")}</p>
        </div>
        {latest && first && (
          <dl className={HERO_STATS_3}>
            <HeroStat
              icon={ScaleIcon}
              label={t("body.latestLabel")}
              value={show(latest.weightG)}
              change={formatDate(fromLocalDay(latest.measuredOn), locale)}
            />
            {change !== null && (
              <HeroStat
                icon={TrendingUpIcon}
                label={t("body.changeLabel", {
                  date: formatDate(fromLocalDay(first.measuredOn), locale),
                })}
                value={`${change > 0 ? "+" : change < 0 ? "−" : "±"}${show(Math.abs(change))}`}
              />
            )}
            <HeroStat
              icon={CalendarDaysIcon}
              label={t("body.entriesLabel")}
              value={String(entries.length)}
            />
          </dl>
        )}
      </Hero>
      <BodyNav />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:gap-6">
        <div className="flex min-w-0 flex-col gap-4 xl:gap-6">
          <Card id="body-log-title" icon={ScaleIcon} tone="lime" title={t("body.logTitle")}>
            <form onSubmit={onSubmit} noValidate className="grid grid-cols-2 items-end gap-3">
              <TextField
                label={t("body.date")}
                type="date"
                value={day}
                error={error.day}
                max={today}
                onChange={(event) => {
                  setDay(event.target.value);
                }}
              />
              <NumberInput
                label={t("body.weight", { unit })}
                value={weight}
                decimal
                error={error.weight}
                onChange={setWeight}
              />
              <Button
                type="submit"
                className="col-span-2 min-h-12 font-bold"
                disabled={save.isPending}
              >
                {t("body.save")}
              </Button>
            </form>
          </Card>
          <RemindersCard />
        </div>
        <div className="flex min-w-0 flex-col gap-4 xl:gap-6">
          {weights.isPending && <p role="status">{t("library.loading")}</p>}
          {weights.isSuccess && entries.length === 0 && (
            <p className={`p-4 text-sen-fg-muted ${CARD}`}>{t("body.empty")}</p>
          )}
          {entries.length > 1 && (
            <Card id="body-chart-title" icon={ChartLineIcon} tone="muscle" title={t("body.chart")}>
              <LineChart
                label={t("body.chart")}
                points={entries.map((e) => ({
                  date: fromLocalDay(e.measuredOn),
                  value: e.weightG,
                }))}
                formatValue={(g) => show(Math.max(0, Math.round(g)))}
                formatDate={(d) => formatDate(d, locale)}
                valueHeading={t("body.weight", { unit })}
              />
            </Card>
          )}
          {entries.length > 0 && (
            <Card id="body-entries-title" icon={ListIcon} title={t("body.entries")}>
              <ul className="-mx-4 divide-y divide-[var(--fit-line)] border-t border-[var(--fit-line)] md:-mx-5">
                {[...entries].reverse().map((e) => {
                  const date = formatDate(fromLocalDay(e.measuredOn), locale);
                  return (
                    <li key={e.measuredOn} className="flex items-center gap-3 px-4 py-1.5 md:px-5">
                      <span className="flex-1">{date}</span>
                      <span className="font-display text-lg font-semibold tabular-nums">
                        {show(e.weightG)}
                      </span>
                      <button
                        type="button"
                        aria-label={t("body.delete", { date })}
                        className="flex size-10 items-center justify-center rounded-sen-full text-sen-fg-muted hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring"
                        onClick={() => {
                          remove.mutate(e.measuredOn);
                        }}
                      >
                        <XIcon aria-hidden="true" className="size-5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
