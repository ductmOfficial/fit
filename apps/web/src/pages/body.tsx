import { toGrams } from "@fit/core";
import { BODY_WEIGHT_RANGE_G, DEFAULT_SETTINGS, deleteBodyWeight, saveBodyWeight } from "@fit/db";
import { Button, TextField } from "@ductmofficial/sen-ui";
import { XIcon } from "lucide-react";
import { useState, type SubmitEvent } from "react";

import { BodyNav } from "../components/body-nav";
import { LineChart } from "../components/line-chart";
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
    <section aria-labelledby="body-title" className="flex flex-col gap-5">
      <BodyNav />
      <div className="flex flex-col gap-1">
        <h1 id="body-title" className="text-2xl font-semibold">
          {t("body.title")}
        </h1>
        <p className="text-sen-sm text-sen-fg-muted">{t("body.private")}</p>
      </div>
      <RemindersCard />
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
        <Button type="submit" className="col-span-2 min-h-12" disabled={save.isPending}>
          {t("body.save")}
        </Button>
      </form>

      {weights.isPending && <p role="status">{t("library.loading")}</p>}
      {weights.isSuccess && entries.length === 0 && (
        <p className="text-sen-fg-muted">{t("body.empty")}</p>
      )}
      {latest && first && (
        <div className="flex flex-col gap-1">
          <p className="text-lg font-semibold">
            {t("body.latest", {
              weight: show(latest.weightG),
              date: formatDate(fromLocalDay(latest.measuredOn), locale),
            })}
          </p>
          {change !== null && (
            <p className="text-sen-fg-muted">
              {t("body.change", {
                change: `${change > 0 ? "+" : change < 0 ? "−" : "±"}${show(Math.abs(change))}`,
                date: formatDate(fromLocalDay(first.measuredOn), locale),
              })}
            </p>
          )}
        </div>
      )}
      {entries.length > 1 && (
        <section aria-labelledby="body-chart-title" className="flex flex-col gap-1">
          <h2 id="body-chart-title" className="text-lg font-semibold">
            {t("body.chart")}
          </h2>
          <LineChart
            label={t("body.chart")}
            points={entries.map((e) => ({ date: fromLocalDay(e.measuredOn), value: e.weightG }))}
            formatValue={(g) => show(Math.max(0, Math.round(g)))}
            formatDate={(d) => formatDate(d, locale)}
            valueHeading={t("body.weight", { unit })}
          />
        </section>
      )}
      {entries.length > 0 && (
        <section aria-labelledby="body-entries-title" className="flex flex-col gap-2">
          <h2 id="body-entries-title" className="text-lg font-semibold">
            {t("body.entries")}
          </h2>
          <ul className="divide-y divide-sen-border-subtle rounded-sen-lg border border-sen-border-subtle">
            {[...entries].reverse().map((e) => {
              const date = formatDate(fromLocalDay(e.measuredOn), locale);
              return (
                <li key={e.measuredOn} className="flex items-center gap-3 px-4 py-2">
                  <span className="flex-1">{date}</span>
                  <span className="font-medium tabular-nums">{show(e.weightG)}</span>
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
        </section>
      )}
    </section>
  );
}
