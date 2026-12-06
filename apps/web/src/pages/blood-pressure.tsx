import { HOME_REFERENCE, averageReadings } from "@fit/core";
import {
  ARMS,
  BP_LOCATIONS,
  InvalidInputError,
  createReading,
  deleteReading,
  type BpLocation,
  type ReadingInput,
} from "@fit/db";
import { Button, Select, SelectItem, TextField } from "@ductmofficial/sen-ui";
import {
  ActivityIcon,
  HeartPulseIcon,
  HouseIcon,
  ListIcon,
  XIcon,
  CalendarDaysIcon,
} from "lucide-react";
import { useState, type SubmitEvent } from "react";

import { BodyNav } from "../components/body-nav";
import { BpChart } from "../components/bp-chart";
import { Card, Eyebrow, Hero, HERO_STATS_3, HeroStat } from "../components/fitness";
import { NumberInput, parseWhole } from "../components/number-input";
import { useDbMutation, useReadings } from "../db/queries";
import { useT } from "../i18n/translate";
import { formatClockTime, formatDate } from "../lib/format";
import { usePreferences } from "../lib/preferences";
import { useNow } from "../lib/use-now";

const LOCATION_KEY = "fit:bp-location";

/** The place of the last reading, kept on this device for the next one. */
function lastLocation(): BpLocation {
  try {
    const saved = localStorage.getItem(LOCATION_KEY);
    return (BP_LOCATIONS as readonly string[]).includes(saved ?? "")
      ? (saved as BpLocation)
      : "home";
  } catch {
    return "home";
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
const localInput = (d: Date) =>
  `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

type Arm = "none" | (typeof ARMS)[number];

export function BloodPressurePage() {
  const t = useT();
  const { locale } = usePreferences();
  const readings = useReadings();
  const now = useNow(60_000);
  const [when, setWhen] = useState(() => localInput(new Date()));
  const [systolic, setSystolic] = useState("");
  const [diastolic, setDiastolic] = useState("");
  const [pulse, setPulse] = useState("");
  const [location, setLocation] = useState<BpLocation>(lastLocation);
  const [caffeine, setCaffeine] = useState("");
  const [arm, setArm] = useState<Arm>("none");
  const [note, setNote] = useState("");
  const [errorField, setErrorField] = useState<string | null>(null);

  const save = useDbMutation(async (db, input: ReadingInput) => createReading(db, input));
  const remove = useDbMutation(async (db, id: string) => {
    await deleteReading(db, id);
  });

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const measuredAt = new Date(when);
    const s = parseWhole(systolic);
    const d = parseWhole(diastolic);
    const missing = Number.isNaN(measuredAt.getTime())
      ? "when"
      : s === null
        ? "systolic"
        : d === null
          ? "diastolic"
          : null;
    if (missing || s === null || d === null) {
      setErrorField(missing);
      return;
    }
    setErrorField(null);
    save
      .mutateAsync({
        measuredAt,
        systolic: s,
        diastolic: d,
        pulse: parseWhole(pulse),
        location,
        device: null,
        minutesSinceCaffeine: parseWhole(caffeine),
        arm: arm === "none" ? null : arm,
        scanId: null,
        note: note.trim() === "" ? null : note.trim(),
      })
      .then(
        () => {
          try {
            localStorage.setItem(LOCATION_KEY, location);
          } catch {
            // Remembering the place is a convenience only.
          }
          setSystolic("");
          setDiastolic("");
          setPulse("");
          setCaffeine("");
          setNote("");
          setWhen(localInput(new Date()));
        },
        (error: unknown) => {
          setErrorField(error instanceof InvalidInputError ? error.field : "unknown");
        },
      );
  };

  const list = readings.data ?? [];
  const home = averageReadings(
    list.filter((r) => r.location === "home"),
    now,
  );
  const invalid = (field: string) => (errorField === field ? t("bp.invalid") : undefined);

  const latest = list[0];

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <Hero labelledBy="bp-title">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow>{t("body.eyebrow")}</Eyebrow>
          <h1
            id="bp-title"
            className="font-display text-[2.375rem] leading-none font-bold md:text-[3.25rem]"
          >
            {t("bp.title")}
          </h1>
          <p className="max-w-xl text-sen-sm text-[var(--fit-hero-muted)]">{t("bp.intro")}</p>
        </div>
        {readings.isSuccess && (
          <dl className={HERO_STATS_3}>
            <HeroStat
              icon={HouseIcon}
              label={t("bp.homeAverageLabel")}
              value={home ? `${String(home.systolic)}/${String(home.diastolic)}` : "—"}
              change={
                home ? t("bp.homeAverageCount", { count: home.count }) : t("bp.noHomeAverage")
              }
            />
            {latest && (
              <HeroStat
                icon={HeartPulseIcon}
                label={t("bp.latest")}
                value={`${String(latest.systolic)}/${String(latest.diastolic)}`}
                change={`${formatDate(latest.measuredAt, locale)} · ${t(`bp.location.${latest.location}`)}`}
              />
            )}
            <HeroStat icon={CalendarDaysIcon} label={t("bp.count")} value={String(list.length)} />
          </dl>
        )}
      </Hero>
      <BodyNav />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:gap-6">
        <Card id="bp-log-title" icon={HeartPulseIcon} tone="heart" title={t("bp.logTitle")}>
          <form onSubmit={onSubmit} noValidate className="grid grid-cols-3 items-end gap-3">
            <NumberInput
              label={t("bp.systolic")}
              value={systolic}
              error={invalid("systolic")}
              onChange={setSystolic}
            />
            <NumberInput
              label={t("bp.diastolic")}
              value={diastolic}
              error={invalid("diastolic")}
              onChange={setDiastolic}
            />
            <NumberInput
              label={t("bp.pulse")}
              value={pulse}
              error={invalid("pulse")}
              onChange={setPulse}
            />
            <Select
              label={t("bp.location")}
              value={location}
              className="col-span-3 sm:col-span-1"
              onChange={(key) => {
                setLocation(key as BpLocation);
              }}
            >
              {BP_LOCATIONS.map((l) => (
                <SelectItem key={l} id={l}>
                  {t(`bp.location.${l}`)}
                </SelectItem>
              ))}
            </Select>
            <TextField
              label={t("bp.when")}
              type="datetime-local"
              value={when}
              error={invalid("when")}
              className="col-span-3 sm:col-span-2"
              onChange={(e) => {
                setWhen(e.target.value);
              }}
            />
            <details className="col-span-3">
              <summary className="cursor-pointer text-sen-sm text-sen-fg-muted">
                {t("bp.caffeine")}, {t("bp.arm").toLowerCase()}, {t("bp.note").toLowerCase()}
              </summary>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <NumberInput label={t("bp.caffeine")} value={caffeine} onChange={setCaffeine} />
                <Select
                  label={t("bp.arm")}
                  value={arm}
                  onChange={(key) => {
                    setArm(key as Arm);
                  }}
                >
                  {(["none", ...ARMS] as const).map((a) => (
                    <SelectItem key={a} id={a}>
                      {t(`bp.arm.${a}`)}
                    </SelectItem>
                  ))}
                </Select>
                <TextField
                  label={t("bp.note")}
                  value={note}
                  className="col-span-2"
                  onChange={(e) => {
                    setNote(e.target.value);
                  }}
                />
              </div>
            </details>
            {errorField === "unknown" && (
              <p role="alert" className="col-span-3 text-sen-danger">
                {t("common.saveFailed")}
              </p>
            )}
            <Button
              type="submit"
              className="col-span-3 min-h-12 font-bold"
              disabled={save.isPending}
            >
              {t("bp.save")}
            </Button>
          </form>
        </Card>
        <div className="flex min-w-0 flex-col gap-4 xl:gap-6">
          {list.length > 0 && (
            <Card id="bp-chart-title" icon={ActivityIcon} tone="heart" title={t("bp.chart")}>
              <BpChart readings={list} formatDate={(d) => formatDate(d, locale)} />
              <p className="text-sen-sm text-sen-fg-muted">
                {t("bp.reference", {
                  systolic: HOME_REFERENCE.systolic,
                  diastolic: HOME_REFERENCE.diastolic,
                })}
              </p>
            </Card>
          )}
          <Card id="bp-list-title" icon={ListIcon} title={t("bp.readings")}>
            {readings.isPending && <p role="status">{t("library.loading")}</p>}
            {readings.isSuccess && list.length === 0 && (
              <p className="text-sen-fg-muted">{t("bp.empty")}</p>
            )}
            {list.length > 0 && (
              <ul className="-mx-4 divide-y divide-[var(--fit-line)] border-t border-[var(--fit-line)] md:-mx-5">
                {list.map((r) => {
                  const date = `${formatDate(r.measuredAt, locale)}, ${formatClockTime(r.measuredAt, locale)}`;
                  const extra = [
                    t(`bp.location.${r.location}`),
                    r.pulse === null ? null : t("bp.rowPulse", { pulse: r.pulse }),
                    r.minutesSinceCaffeine === null
                      ? null
                      : t("bp.rowCaffeine", { minutes: r.minutesSinceCaffeine }),
                    r.note,
                  ].filter(Boolean);
                  return (
                    <li key={r.id} className="flex items-center gap-3 px-4 py-2 md:px-5">
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="font-display text-lg font-semibold tabular-nums">
                          {t("bp.row", { systolic: r.systolic, diastolic: r.diastolic })}
                        </span>
                        <span className="text-sen-sm text-sen-fg-muted">
                          {date} · {extra.join(" · ")}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={t("bp.delete", { date })}
                        className="flex size-10 items-center justify-center rounded-sen-full text-sen-fg-muted hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring"
                        onClick={() => {
                          remove.mutate(r.id);
                        }}
                      >
                        <XIcon aria-hidden="true" className="size-5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
