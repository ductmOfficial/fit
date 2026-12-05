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
import { XIcon } from "lucide-react";
import { useState, type SubmitEvent } from "react";

import { BodyNav } from "../components/body-nav";
import { BpChart } from "../components/bp-chart";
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

  return (
    <section aria-labelledby="bp-title" className="flex flex-col gap-5">
      <BodyNav />
      <div className="flex flex-col gap-1">
        <h1 id="bp-title" className="text-2xl font-semibold">
          {t("bp.title")}
        </h1>
        <p className="text-sen-sm text-sen-fg-muted">{t("bp.intro")}</p>
      </div>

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
        <Button type="submit" className="col-span-3 min-h-12" disabled={save.isPending}>
          {t("bp.save")}
        </Button>
      </form>

      {readings.isSuccess && (
        <p className="text-lg font-semibold">
          {home
            ? `${t("bp.homeAverage", { reading: `${String(home.systolic)}/${String(home.diastolic)} mmHg` })} · ${t("bp.homeAverageCount", { count: home.count })}`
            : t("bp.noHomeAverage")}
        </p>
      )}

      {list.length > 0 && (
        <section aria-labelledby="bp-chart-title" className="flex flex-col gap-1">
          <h2 id="bp-chart-title" className="text-lg font-semibold">
            {t("bp.chart")}
          </h2>
          <BpChart readings={list} formatDate={(d) => formatDate(d, locale)} />
          <p className="text-sen-sm text-sen-fg-muted">
            {t("bp.reference", {
              systolic: HOME_REFERENCE.systolic,
              diastolic: HOME_REFERENCE.diastolic,
            })}
          </p>
        </section>
      )}

      <section aria-labelledby="bp-list-title" className="flex flex-col gap-2">
        <h2 id="bp-list-title" className="text-lg font-semibold">
          {t("bp.readings")}
        </h2>
        {readings.isPending && <p role="status">{t("library.loading")}</p>}
        {readings.isSuccess && list.length === 0 && (
          <p className="text-sen-fg-muted">{t("bp.empty")}</p>
        )}
        {list.length > 0 && (
          <ul className="divide-y divide-sen-border-subtle rounded-sen-lg border border-sen-border-subtle">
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
                <li key={r.id} className="flex items-center gap-3 px-4 py-2">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium tabular-nums">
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
      </section>
    </section>
  );
}
