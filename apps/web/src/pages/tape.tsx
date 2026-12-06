import { TAPE_KINDS, deleteTapeDay, saveTapeDay, type TapeDay, type TapeKind } from "@fit/db";
import { Button, TextField } from "@ductmofficial/sen-ui";
import { ChartLineIcon, PercentIcon, RulerIcon, TableIcon, XIcon } from "lucide-react";
import { useState, type SubmitEvent } from "react";

import { BodyNav } from "../components/body-nav";
import { Card, Eyebrow, Hero, HERO_STATS_3, HeroStat } from "../components/fitness";
import { LineChart } from "../components/line-chart";
import { NumberInput } from "../components/number-input";
import { useDbMutation, useScans, useTapeDays } from "../db/queries";
import { useT } from "../i18n/translate";
import { fromLocalDay, toLocalDay } from "../lib/day";
import { formatDate, formatNumber, parseDecimal } from "../lib/format";
import { usePreferences } from "../lib/preferences";

type Values = Record<TapeKind, string>;
const EMPTY: Values = {
  chest: "",
  waist: "",
  hip: "",
  shoulder_circumference: "",
  shoulder_width: "",
};

/** A ratio to two decimals, or a dash. */
function ratio(a: number | undefined, b: number | undefined | null): string {
  return a && b ? (a / b).toFixed(2) : "—";
}

export function TapePage() {
  const t = useT();
  const { locale } = usePreferences();
  const days = useTapeDays();
  const scans = useScans();
  const [today] = useState(() => toLocalDay(new Date()));
  const [day, setDay] = useState(today);
  const [values, setValues] = useState<Values>(EMPTY);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Partial<Record<TapeKind | "form", string>>>({});

  const save = useDbMutation(
    async (db, input: { day: string; mm: Partial<Record<TapeKind, number>>; note: string }) => {
      await saveTapeDay(db, input.day, input.mm, input.note);
    },
  );
  const remove = useDbMutation(async (db, measuredOn: string) => {
    await deleteTapeDay(db, measuredOn);
  });

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const mm: Partial<Record<TapeKind, number>> = {};
    const next: typeof errors = {};
    for (const kind of TAPE_KINDS) {
      if (values[kind].trim() === "") continue;
      const cm = parseDecimal(values[kind]);
      if (cm === null || cm < 10 || cm > 300) next[kind] = t("tape.invalid");
      else mm[kind] = Math.round(cm * 10);
    }
    if (Object.keys(mm).length === 0 && Object.keys(next).length === 0)
      next.form = t("tape.needOne");
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    save.mutate(
      { day, mm, note },
      {
        onSuccess: () => {
          setValues(EMPTY);
          setNote("");
        },
      },
    );
  };

  // Height for waist/height comes from the latest report that has one.
  const height = scans.data?.find((s) => s.heightMm !== null)?.heightMm ?? null;
  const list: readonly TapeDay[] = days.data ?? [];
  const waist = list.flatMap((d) =>
    d.values.waist === undefined
      ? []
      : [{ date: fromLocalDay(d.measuredOn), value: d.values.waist / 10 }],
  );
  const cm = (mm: number | undefined) => (mm === undefined ? "—" : formatNumber(mm / 10, locale));

  const newest = list.at(-1);
  const oldest = list[0];
  const waistChange =
    newest?.values.waist !== undefined && oldest?.values.waist !== undefined && list.length > 1
      ? newest.values.waist - oldest.values.waist
      : null;

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <Hero labelledBy="tape-title">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow>{t("body.eyebrow")}</Eyebrow>
          <h1
            id="tape-title"
            className="font-display text-[2.375rem] leading-none font-bold md:text-[3.25rem]"
          >
            {t("tape.title")}
          </h1>
          <p className="max-w-xl text-sen-sm text-[var(--fit-hero-muted)]">{t("tape.intro")}</p>
        </div>
        {newest && (
          <dl className={HERO_STATS_3}>
            <HeroStat
              icon={RulerIcon}
              label={t("tape.waistLabel")}
              value={`${cm(newest.values.waist)} cm`}
              change={
                waistChange === null || !oldest
                  ? formatDate(fromLocalDay(newest.measuredOn), locale)
                  : t("tape.since", {
                      change: `${waistChange > 0 ? "+" : waistChange < 0 ? "−" : "±"}${formatNumber(Math.abs(waistChange) / 10, locale)} cm`,
                      date: formatDate(fromLocalDay(oldest.measuredOn), locale),
                    })
              }
              tone={
                waistChange === null
                  ? "neutral"
                  : waistChange < 0
                    ? "good"
                    : waistChange > 0
                      ? "bad"
                      : "neutral"
              }
            />
            <HeroStat
              icon={PercentIcon}
              label={t("tape.whr")}
              value={ratio(newest.values.waist, newest.values.hip)}
            />
            <HeroStat
              icon={PercentIcon}
              label={t("tape.whtr")}
              value={ratio(newest.values.waist, height)}
            />
          </dl>
        )}
      </Hero>
      <BodyNav />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:gap-6">
        <Card id="tape-log-title" icon={RulerIcon} tone="lime" title={t("tape.logTitle")}>
          <form onSubmit={onSubmit} noValidate className="grid grid-cols-2 gap-3">
            <TextField
              label={t("tape.date")}
              type="date"
              value={day}
              max={today}
              className="col-span-2"
              onChange={(e) => {
                setDay(e.target.value);
              }}
            />
            {TAPE_KINDS.map((kind) => (
              <NumberInput
                key={kind}
                label={t(`tape.${kind}`)}
                value={values[kind]}
                decimal
                error={errors[kind]}
                onChange={(v) => {
                  setValues((current) => ({ ...current, [kind]: v }));
                }}
              />
            ))}
            <TextField
              label={t("tape.note")}
              value={note}
              className="col-span-2"
              onChange={(e) => {
                setNote(e.target.value);
              }}
            />
            {errors.form && (
              <p role="alert" className="col-span-2 text-sen-danger">
                {errors.form}
              </p>
            )}
            <Button
              type="submit"
              className="col-span-2 min-h-12 font-bold"
              disabled={save.isPending}
            >
              {t("tape.save")}
            </Button>
          </form>
        </Card>
        {waist.length > 1 && (
          <Card id="tape-chart-title" icon={ChartLineIcon} tone="muscle" title={t("tape.chart")}>
            <LineChart
              label={t("tape.chart")}
              points={waist}
              formatValue={(v) => `${formatNumber(v, locale)} cm`}
              formatDate={(d) => formatDate(d, locale)}
              valueHeading={t("tape.waist")}
            />
          </Card>
        )}
      </div>
      <Card id="tape-days-title" icon={TableIcon} title={t("tape.days")}>
        {days.isPending && <p role="status">{t("library.loading")}</p>}
        {days.isSuccess && list.length === 0 && (
          <p className="text-sen-fg-muted">{t("tape.empty")}</p>
        )}
        {list.length > 0 && (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sen-sm">
              <thead>
                <tr>
                  <th scope="col" className="py-1 font-semibold">
                    {t("tape.date")}
                  </th>
                  {TAPE_KINDS.map((kind) => (
                    <th key={kind} scope="col" className="py-1 text-right font-semibold">
                      {t(`tape.${kind}`).replace(" (cm)", "")}
                    </th>
                  ))}
                  <th scope="col" className="py-1 text-right font-semibold">
                    {t("tape.whr")}
                  </th>
                  <th scope="col" className="py-1 text-right font-semibold">
                    {t("tape.whtr")}
                  </th>
                  <th scope="col" className="py-1">
                    <span className="sr-only">{t("scanDetail.delete")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...list].reverse().map((d) => {
                  const date = formatDate(fromLocalDay(d.measuredOn), locale);
                  return (
                    <tr key={d.measuredOn} className="border-t border-sen-border-subtle">
                      <th scope="row" className="py-1 font-normal">
                        {date}
                        {d.note && <span className="block text-sen-fg-muted">{d.note}</span>}
                      </th>
                      {TAPE_KINDS.map((kind) => (
                        <td key={kind} className="py-1 text-right tabular-nums">
                          {cm(d.values[kind])}
                        </td>
                      ))}
                      <td className="py-1 text-right tabular-nums">
                        {ratio(d.values.waist, d.values.hip)}
                      </td>
                      <td className="py-1 text-right tabular-nums">
                        {ratio(d.values.waist, height)}
                      </td>
                      <td className="py-1 text-right">
                        <button
                          type="button"
                          aria-label={t("tape.delete", { date })}
                          className="inline-flex size-10 items-center justify-center rounded-sen-full text-sen-fg-muted hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring"
                          onClick={() => {
                            remove.mutate(d.measuredOn);
                          }}
                        >
                          <XIcon aria-hidden="true" className="size-5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {height !== null && list.length > 0 && (
          <p className="text-sen-sm text-sen-fg-muted">
            {t("tape.heightNote", { height: formatNumber(height / 10, locale) })}
          </p>
        )}
      </Card>
    </div>
  );
}
