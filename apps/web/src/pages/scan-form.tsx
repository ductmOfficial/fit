import {
  BODY_REGIONS,
  DEFAULT_SETTINGS,
  InvalidInputError,
  createScan,
  emptyScanInput,
  updateScan,
  type BodyRegion,
  type ScanInput,
  type SegmentInput,
} from "@fit/db";
import { Button, Checkbox, Select, SelectItem, TextField } from "@ductmofficial/sen-ui";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { useState, type SubmitEvent } from "react";

import { PageTitle } from "../components/fitness";
import { BodyNav } from "../components/body-nav";
import { NumberInput, parseWhole } from "../components/number-input";
import { ScanImportPanel } from "../components/scan-import-panel";
import { useDbMutation, useScan, useSettings } from "../db/queries";
import type { MessageKey } from "../i18n/messages";
import { useT } from "../i18n/translate";
import { parseDecimal } from "../lib/format";
import {
  SCAN_FIELDS,
  scanField,
  toFieldText,
  toStored,
  unitOf,
  type ScanField,
} from "../lib/scan-fields";
import type { ScanImport } from "../lib/scan-import";
import type { Scan } from "@fit/db";
import type { MassUnit } from "@fit/core";

type Fasted = "unknown" | "yes" | "no";

interface SegmentDraft {
  lean: string;
  fat: string;
  imbalance: string;
  fatVerified: boolean;
}

interface Draft {
  when: string;
  device: string;
  version: string;
  location: string;
  fasted: Fasted;
  caffeine: string;
  bodyType: string;
  note: string;
  values: Record<string, string>;
  ranges: Record<string, { low: string; high: string }>;
  segments: Record<BodyRegion, SegmentDraft>;
  dailyWeight: boolean;
  bp: { systolic: string; diastolic: string; pulse: string };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** `YYYY-MM-DDTHH:mm` in local time, for a datetime-local field. */
function toLocalInput(date: Date): string {
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const MASS_FIELD = scanField("leanMassG");

const shown = toFieldText;

function toDraft(scan: Scan | null, unit: MassUnit): Draft {
  const values: Record<string, string> = {};
  const ranges: Record<string, { low: string; high: string }> = {};
  for (const field of SCAN_FIELDS) {
    values[field.key] = shown(field, scan?.[field.key], unit);
    const range = scan?.ranges?.[field.key];
    ranges[field.key] = {
      low: shown(field, range?.low, unit),
      high: shown(field, range?.high, unit),
    };
  }
  const segments = Object.fromEntries(
    BODY_REGIONS.map((region) => {
      const seg = scan?.segments.find((s) => s.region === region);
      return [
        region,
        {
          lean: shown(MASS_FIELD, seg?.leanG, unit),
          fat: shown(MASS_FIELD, seg?.fatG, unit),
          imbalance: seg?.leanImbalanceX10 == null ? "" : String(seg.leanImbalanceX10 / 10),
          fatVerified: seg?.fatVerified ?? true,
        },
      ];
    }),
  ) as Record<BodyRegion, SegmentDraft>;
  return {
    when: toLocalInput(scan?.measuredAt ?? new Date()),
    device: scan?.device ?? "",
    version: scan?.deviceVersion ?? "",
    location: scan?.location ?? "",
    fasted: scan?.fasted == null ? "unknown" : scan.fasted ? "yes" : "no",
    caffeine: scan?.minutesSinceCaffeine == null ? "" : String(scan.minutesSinceCaffeine),
    bodyType: scan?.bodyType ?? "",
    note: scan?.note ?? "",
    values,
    ranges,
    segments,
    dailyWeight: scan === null,
    bp: { systolic: "", diastolic: "", pulse: "" },
  };
}

const text = (value: string) => (value.trim() === "" ? null : value.trim());

/** The draft as values to save, or the field that could not be read. */
function fromDraft(
  draft: Draft,
  unit: MassUnit,
): { input: ScanInput; segments: SegmentInput[] } | { field: string } {
  const measuredAt = new Date(draft.when);
  if (Number.isNaN(measuredAt.getTime())) return { field: "when" };
  const number = (field: ScanField, raw: string): number | null | undefined => {
    if (raw.trim() === "") return null;
    const value = parseDecimal(raw.replace(/^-/, ""));
    if (value === null) return undefined;
    return toStored(field, raw.trim().startsWith("-") ? -value : value, unit);
  };
  const input = { ...emptyScanInput(measuredAt, 0) } as Record<string, unknown>;
  const ranges: Record<string, { low?: number; high?: number }> = {};
  for (const field of SCAN_FIELDS) {
    const value = number(field, draft.values[field.key] ?? "");
    if (value === undefined) return { field: field.key };
    input[field.key] = value;
    const low = number(field, draft.ranges[field.key]?.low ?? "");
    const high = number(field, draft.ranges[field.key]?.high ?? "");
    if (low === undefined || high === undefined) return { field: field.key };
    if (low !== null || high !== null) {
      ranges[field.key] = { ...(low !== null && { low }), ...(high !== null && { high }) };
    }
  }
  if (input.weightG === null) return { field: "weightG" };
  const caffeine = draft.caffeine.trim() === "" ? null : Number.parseInt(draft.caffeine, 10);
  const segments: SegmentInput[] = BODY_REGIONS.map((region) => {
    const seg = draft.segments[region];
    const imbalance = parseDecimal(seg.imbalance.replace(/^-/, ""));
    return {
      region,
      leanG: number(MASS_FIELD, seg.lean) ?? null,
      fatG: number(MASS_FIELD, seg.fat) ?? null,
      leanImbalanceX10:
        imbalance === null
          ? null
          : Math.round((seg.imbalance.startsWith("-") ? -imbalance : imbalance) * 10),
      fatVerified: seg.fatVerified,
    };
  });
  return {
    input: {
      ...(input as ScanInput),
      device: text(draft.device),
      deviceVersion: text(draft.version),
      location: text(draft.location),
      fasted: draft.fasted === "unknown" ? null : draft.fasted === "yes",
      minutesSinceCaffeine: caffeine,
      bodyType: text(draft.bodyType),
      note: text(draft.note),
      ranges: Object.keys(ranges).length > 0 ? ranges : null,
    },
    segments,
  };
}

const route = getRouteApi("/body/scans/$scanId/edit");

export function NewScanPage() {
  return <ScanForm scan={null} />;
}

export function EditScanPage() {
  const t = useT();
  const { scanId } = route.useParams();
  const scan = useScan(scanId);
  if (scan.isPending) return <p role="status">{t("library.loading")}</p>;
  if (scan.isError || scan.data === null) {
    return (
      <section className="flex flex-col gap-3">
        <PageTitle title={t("scanForm.editTitle")} />
        <p role="alert">{t("scanForm.notFound")}</p>
        <Link to="/body/scans" className="text-sen-accent-text underline">
          {t("scans.title")}
        </Link>
      </section>
    );
  }
  return <ScanForm key={scan.data.id} scan={scan.data} />;
}

const GROUPS: readonly { id: ScanField["group"]; label: MessageKey }[] = [
  { id: "basic", label: "scanForm.basics" },
  { id: "composition", label: "scanForm.composition" },
  { id: "energy", label: "scanForm.energy" },
  { id: "goal", label: "scanForm.goal" },
];

function ScanForm({ scan }: { readonly scan: Scan | null }) {
  const t = useT();
  const navigate = useNavigate();
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const [draft, setDraft] = useState<Draft>(() => toDraft(scan, unit));
  const [errorField, setErrorField] = useState<string | null>(null);

  const save = useDbMutation(async (db, value: { input: ScanInput; segments: SegmentInput[] }) => {
    if (scan) {
      await updateScan(db, scan.id, value.input, value.segments);
      return scan.id;
    }
    const systolic = parseWhole(draft.bp.systolic);
    const diastolic = parseWhole(draft.bp.diastolic);
    return createScan(db, value.input, value.segments, {
      ...(draft.dailyWeight && { dailyWeightDay: draft.when.slice(0, 10) }),
      ...(systolic !== null &&
        diastolic !== null && {
          stationReading: { systolic, diastolic, pulse: parseWhole(draft.bp.pulse) },
        }),
    });
  });

  const setValue = (key: string, value: string) => {
    setDraft((d) => ({ ...d, values: { ...d.values, [key]: value } }));
  };
  const setRange = (key: string, side: "low" | "high", value: string) => {
    setDraft((d) => ({
      ...d,
      ranges: {
        ...d.ranges,
        [key]: { low: d.ranges[key]?.low ?? "", high: d.ranges[key]?.high ?? "", [side]: value },
      },
    }));
  };
  const setSegment = (region: BodyRegion, patch: Partial<SegmentDraft>) => {
    setDraft((d) => ({
      ...d,
      segments: { ...d.segments, [region]: { ...d.segments[region], ...patch } },
    }));
  };

  /** Takes what a filled template gave, keeping everything it left empty. */
  const applyImport = (data: ScanImport) => {
    setErrorField(null);
    setDraft((d) => ({
      ...d,
      when: data.when ?? d.when,
      device: data.device ?? d.device,
      version: data.version ?? d.version,
      location: data.location ?? d.location,
      bodyType: data.bodyType ?? d.bodyType,
      fasted: data.fasted ?? d.fasted,
      caffeine: data.caffeine ?? d.caffeine,
      values: { ...d.values, ...data.values },
      ranges: Object.fromEntries(
        Object.entries(d.ranges).map(([key, range]) => [
          key,
          { ...range, ...data.ranges[key as keyof typeof data.ranges] },
        ]),
      ),
      segments: Object.fromEntries(
        BODY_REGIONS.map((region) => [region, { ...d.segments[region], ...data.segments[region] }]),
      ) as Record<BodyRegion, SegmentDraft>,
      bp: { ...d.bp, ...data.bp },
    }));
  };

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = fromDraft(draft, unit);
    if ("field" in result) {
      setErrorField(result.field);
      return;
    }
    setErrorField(null);
    save.mutateAsync(result).then(
      (id) => void navigate({ to: "/body/scans/$scanId", params: { scanId: id } }),
      (error: unknown) => {
        setErrorField(error instanceof InvalidInputError ? error.field : "unknown");
      },
    );
  };

  const errorFor = (key: string) =>
    errorField === key
      ? key === "weightG" && (draft.values.weightG ?? "").trim() === ""
        ? t("scanForm.weightRequired")
        : t("scanForm.invalid")
      : undefined;

  return (
    <section aria-labelledby="scan-form-title" className="flex flex-col gap-4">
      <BodyNav />
      <PageTitle
        id="scan-form-title"
        eyebrow={t("scans.heading")}
        title={scan ? t("scanForm.editTitle") : t("scanForm.newTitle")}
      />
      {!scan && <ScanImportPanel unit={unit} onImport={applyImport} />}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-lg font-semibold">{t("scanDetail.conditions")}</legend>
          <TextField
            label={t("scanForm.when")}
            type="datetime-local"
            value={draft.when}
            error={errorField === "when" ? t("scanForm.invalid") : undefined}
            onChange={(e) => {
              setDraft({ ...draft, when: e.target.value });
            }}
          />
          <TextField
            label={t("scanForm.location")}
            value={draft.location}
            onChange={(e) => {
              setDraft({ ...draft, location: e.target.value });
            }}
          />
          <TextField
            label={t("scanForm.device")}
            value={draft.device}
            onChange={(e) => {
              setDraft({ ...draft, device: e.target.value });
            }}
          />
          <TextField
            label={t("scanForm.version")}
            value={draft.version}
            onChange={(e) => {
              setDraft({ ...draft, version: e.target.value });
            }}
          />
          <Select
            label={t("scanForm.fasted")}
            value={draft.fasted}
            onChange={(key) => {
              setDraft({ ...draft, fasted: key as Fasted });
            }}
          >
            {(["unknown", "yes", "no"] as const).map((v) => (
              <SelectItem key={v} id={v}>
                {t(`scanForm.fasted.${v}`)}
              </SelectItem>
            ))}
          </Select>
          <NumberInput
            label={t("scanForm.caffeine")}
            value={draft.caffeine}
            onChange={(v) => {
              setDraft({ ...draft, caffeine: v });
            }}
          />
        </fieldset>

        {GROUPS.map((group) => (
          <fieldset key={group.id} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <legend className="mb-2 text-lg font-semibold">{t(group.label)}</legend>
            {SCAN_FIELDS.filter((f) => f.group === group.id).map((field) => (
              <NumberInput
                key={field.key}
                label={`${t(field.label)}${unitOf(field, unit) ? ` (${unitOf(field, unit)})` : ""}`}
                value={draft.values[field.key] ?? ""}
                decimal={field.decimals > 0}
                signed={field.signed}
                error={errorFor(field.key)}
                onChange={(v) => {
                  setValue(field.key, v);
                }}
              />
            ))}
            {group.id === "basic" && (
              <TextField
                label={t("scanForm.bodyType")}
                value={draft.bodyType}
                className="col-span-2 sm:col-span-3"
                onChange={(e) => {
                  setDraft({ ...draft, bodyType: e.target.value });
                }}
              />
            )}
          </fieldset>
        ))}

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-lg font-semibold">{t("scanForm.regions")}</legend>
          {BODY_REGIONS.map((region) => (
            <div
              key={region}
              role="group"
              aria-label={t(`region.${region}`)}
              className="grid grid-cols-3 items-end gap-2"
            >
              <span className="col-span-3 font-medium">{t(`region.${region}`)}</span>
              <NumberInput
                label={`${t("scanForm.lean")} (${unit})`}
                value={draft.segments[region].lean}
                decimal
                onChange={(v) => {
                  setSegment(region, { lean: v });
                }}
              />
              <NumberInput
                label={`${t("scanForm.fat")} (${unit})`}
                value={draft.segments[region].fat}
                decimal
                onChange={(v) => {
                  setSegment(region, { fat: v });
                }}
              />
              <NumberInput
                label={t("scanForm.imbalance")}
                value={draft.segments[region].imbalance}
                decimal
                signed
                onChange={(v) => {
                  setSegment(region, { imbalance: v });
                }}
              />
              <Checkbox
                className="col-span-3"
                isSelected={draft.segments[region].fatVerified}
                onChange={(v) => {
                  setSegment(region, { fatVerified: v });
                }}
              >
                {t("scanForm.fatVerified")}
              </Checkbox>
            </div>
          ))}
        </fieldset>

        <details className="rounded-sen-md border border-sen-border-subtle p-3">
          <summary className="cursor-pointer font-semibold">{t("scanForm.ranges")}</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {SCAN_FIELDS.filter((f) => f.ranged).map((field) => (
              <div key={field.key} className="contents">
                <NumberInput
                  label={t("scanForm.low", { label: t(field.label) })}
                  value={draft.ranges[field.key]?.low ?? ""}
                  decimal={field.decimals > 0}
                  onChange={(v) => {
                    setRange(field.key, "low", v);
                  }}
                />
                <NumberInput
                  label={t("scanForm.high", { label: t(field.label) })}
                  value={draft.ranges[field.key]?.high ?? ""}
                  decimal={field.decimals > 0}
                  onChange={(v) => {
                    setRange(field.key, "high", v);
                  }}
                />
              </div>
            ))}
          </div>
        </details>

        {!scan && (
          <fieldset className="grid grid-cols-3 gap-3">
            <legend className="mb-2 text-lg font-semibold">{t("scanForm.stationBp")}</legend>
            {(["systolic", "diastolic", "pulse"] as const).map((key) => (
              <NumberInput
                key={key}
                label={t(`bp.${key}`)}
                value={draft.bp[key]}
                error={errorField === key ? t("scanForm.invalid") : undefined}
                onChange={(v) => {
                  setDraft((d) => ({ ...d, bp: { ...d.bp, [key]: v } }));
                }}
              />
            ))}
          </fieldset>
        )}
        <TextField
          label={t("scanForm.note")}
          value={draft.note}
          onChange={(e) => {
            setDraft({ ...draft, note: e.target.value });
          }}
        />
        {!scan && (
          <Checkbox
            isSelected={draft.dailyWeight}
            onChange={(v) => {
              setDraft({ ...draft, dailyWeight: v });
            }}
          >
            {t("scanForm.dailyWeight")}
          </Checkbox>
        )}
        {errorField === "unknown" && (
          <p role="alert" className="text-sen-danger">
            {t("common.saveFailed")}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() =>
              void navigate(
                scan
                  ? { to: "/body/scans/$scanId", params: { scanId: scan.id } }
                  : { to: "/body/scans" },
              )
            }
          >
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </section>
  );
}
