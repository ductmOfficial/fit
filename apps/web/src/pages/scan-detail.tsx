import { comparabilityIssues, rangeStatus, weightChange, type MassUnit } from "@fit/core";
import { DEFAULT_SETTINGS, deleteScan, type Scan } from "@fit/db";
import { Button, Select, SelectItem } from "@ductmofficial/sen-ui";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { BodyNav } from "../components/body-nav";
import { useDbMutation, useScans, useSettings } from "../db/queries";
import { useT } from "../i18n/translate";
import { formatClockTime, formatDate, formatNumber } from "../lib/format";
import { usePreferences, type Locale } from "../lib/preferences";
import { SCAN_FIELDS, scanField, toDisplay, unitOf, type ScanField } from "../lib/scan-fields";

const route = getRouteApi("/body/scans/$scanId");

function format(field: ScanField, stored: number, unit: MassUnit, locale: Locale): string {
  const value = new Intl.NumberFormat(locale, {
    maximumFractionDigits: field.decimals,
    minimumFractionDigits: field.decimals === 2 ? 2 : 0,
  }).format(toDisplay(field, stored, unit));
  const suffix = unitOf(field, unit);
  return suffix ? `${value} ${suffix}` : value;
}

function signed(text: string, value: number): string {
  return value > 0 ? `+${text}` : value < 0 ? `−${text.replace("-", "")}` : `±${text}`;
}

/** Fields shown when comparing two reports. */
const COMPARED = ["weightG", "fatMassG", "smmG", "leanMassG", "pbfX10", "whrX100", "visceralLevel"];

export function ScanDetailPage() {
  const t = useT();
  const { locale } = usePreferences();
  const navigate = useNavigate();
  const { scanId } = route.useParams();
  const scans = useScans();
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const [compareId, setCompareId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const remove = useDbMutation(async (db, id: string) => {
    await deleteScan(db, id);
  });

  if (scans.isPending) return <p role="status">{t("library.loading")}</p>;
  const list = scans.data ?? [];
  const index = list.findIndex((s) => s.id === scanId);
  const scan = list[index];
  if (!scan) {
    return (
      <section className="flex flex-col gap-3">
        <BodyNav />
        <h1 className="text-2xl font-semibold">{t("scans.title")}</h1>
        <p role="alert">{t("scanForm.notFound")}</p>
        <Link to="/body/scans" className="text-sen-accent-text underline">
          {t("scans.title")}
        </Link>
      </section>
    );
  }

  const others = list.filter((s) => s.id !== scan.id);
  // By default, the report just before this one, or the next one for the oldest.
  const other: Scan | undefined =
    others.find((s) => s.id === compareId) ?? list[index + 1] ?? list[index - 1];
  const pair: readonly [Scan, Scan] | null = other
    ? other.measuredAt < scan.measuredAt
      ? [other, scan]
      : [scan, other]
    : null;
  const change = pair ? weightChange(pair[0], pair[1]) : null;
  const issues = other ? comparabilityIssues(scan, other) : [];
  const mass = scanField("weightG");
  const deltaText = (g: number) => signed(format(mass, Math.abs(g), unit, locale), g);

  const conditions = [
    scan.device && `${scan.device}${scan.deviceVersion ? ` ${scan.deviceVersion}` : ""}`,
    scan.location,
    scan.fasted === null ? null : scan.fasted ? t("scanDetail.fasted") : t("scanDetail.notFasted"),
    scan.minutesSinceCaffeine === null
      ? null
      : t("scanDetail.caffeine", { minutes: scan.minutesSinceCaffeine }),
  ].filter(Boolean);

  return (
    <section aria-labelledby="scan-title" className="flex flex-col gap-5">
      <BodyNav />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 id="scan-title" className="text-2xl font-semibold">
            {formatDate(scan.measuredAt, locale)}, {formatClockTime(scan.measuredAt, locale)}
          </h1>
          {conditions.length > 0 && (
            <p className="text-sen-sm text-sen-fg-muted">{conditions.join(" · ")}</p>
          )}
          {scan.bodyType && <p className="text-sen-sm text-sen-fg-muted">{scan.bodyType}</p>}
          {scan.note && <p className="text-sen-sm">{scan.note}</p>}
        </div>
        <Link
          to="/body/scans/$scanId/edit"
          params={{ scanId: scan.id }}
          className="inline-flex min-h-11 items-center rounded-sen-md px-3 text-sen-accent-text underline-offset-4 hover:underline"
        >
          {t("scanDetail.edit")}
        </Link>
      </div>

      <table className="w-full text-left text-sen-sm">
        <caption className="sr-only">{t("scans.title")}</caption>
        <tbody>
          {SCAN_FIELDS.map((field) => {
            const value = scan[field.key];
            if (value === null) return null;
            const range = scan.ranges?.[field.key];
            const status = rangeStatus(value, range);
            return (
              <tr key={field.key} className="border-t border-sen-border-subtle">
                <th scope="row" className="py-2 pr-2 font-normal text-sen-fg-muted">
                  {t(field.label)}
                </th>
                <td className="py-2 pr-2 text-right font-medium tabular-nums">
                  {format(field, value, unit, locale)}
                </td>
                <td className="py-2 text-right">
                  {status && (
                    <span
                      className={
                        status === "normal" ? "text-sen-fg-muted" : "font-semibold text-sen-danger"
                      }
                    >
                      {t(`scanDetail.status.${status}`)}
                    </span>
                  )}
                  {range && (
                    <span className="block text-sen-fg-muted">
                      {t("scanDetail.range", {
                        low: range.low === undefined ? "" : format(field, range.low, unit, locale),
                        high:
                          range.high === undefined ? "" : format(field, range.high, unit, locale),
                      })}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {scan.segments.length > 0 && (
        <section aria-labelledby="regions-title" className="flex flex-col gap-2">
          <h2 id="regions-title" className="text-lg font-semibold">
            {t("scanForm.regions")}
          </h2>
          <table className="w-full text-left text-sen-sm">
            <thead>
              <tr>
                <th scope="col" className="py-1 font-semibold">
                  {t("scanForm.regions")}
                </th>
                <th scope="col" className="py-1 text-right font-semibold">
                  {t("scanForm.lean")}
                </th>
                <th scope="col" className="py-1 text-right font-semibold">
                  {t("scanForm.fat")}
                </th>
              </tr>
            </thead>
            <tbody>
              {scan.segments.map((seg) => (
                <tr key={seg.id} className="border-t border-sen-border-subtle">
                  <th scope="row" className="py-1 font-normal">
                    {t(`region.${seg.region}`)}
                  </th>
                  <td className="py-1 text-right tabular-nums">
                    {seg.leanG === null ? "—" : format(mass, seg.leanG, unit, locale)}
                    {seg.leanImbalanceX10 !== null && (
                      <span className="text-sen-fg-muted">
                        {" "}
                        (
                        {signed(
                          formatNumber(Math.abs(seg.leanImbalanceX10) / 10, locale),
                          seg.leanImbalanceX10,
                        )}
                        %)
                      </span>
                    )}
                  </td>
                  <td className="py-1 text-right tabular-nums">
                    {seg.fatG === null ? "—" : format(mass, seg.fatG, unit, locale)}
                    {seg.fatG !== null && !seg.fatVerified && (
                      <span className="text-sen-fg-muted"> ({t("scanDetail.unverified")})</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section aria-labelledby="compare-title" className="flex flex-col gap-3">
        <h2 id="compare-title" className="text-lg font-semibold">
          {t("scanDetail.compare")}
        </h2>
        {!other ? (
          <p className="text-sen-fg-muted">{t("scanDetail.noCompare")}</p>
        ) : (
          <>
            <Select
              label={t("scanDetail.compare")}
              value={other.id}
              onChange={(key) => {
                setCompareId(String(key));
              }}
            >
              {others.map((s) => (
                <SelectItem key={s.id} id={s.id}>
                  {formatDate(s.measuredAt, locale)}
                </SelectItem>
              ))}
            </Select>
            {change && (
              <div role="status" className="rounded-sen-md bg-sen-surface p-3">
                <p className="font-semibold">
                  {t("scanDetail.change", {
                    weight: deltaText(change.weightG),
                    fat: deltaText(change.fatG),
                    lean: deltaText(change.leanG),
                  })}
                </p>
                {change.fatShare !== null && change.fatShare >= 0 && change.fatShare <= 1 && (
                  <p className="text-sen-sm">
                    {t("scanDetail.fatShare", { share: Math.round(change.fatShare * 100) })}
                  </p>
                )}
              </div>
            )}
            {issues.length > 0 && (
              <div
                role="note"
                className="rounded-sen-md border border-sen-border-subtle p-3 text-sen-sm"
              >
                <p className="font-semibold">{t("scanDetail.notComparable")}</p>
                <ul className="list-disc pl-5">
                  {issues.map((issue) => (
                    <li key={issue}>{t(`scanDetail.issue.${issue}`)}</li>
                  ))}
                </ul>
              </div>
            )}
            {pair && (
              <table className="w-full text-left text-sen-sm">
                <thead>
                  <tr>
                    <th scope="col" className="py-1" />
                    <th scope="col" className="py-1 text-right font-semibold">
                      {formatDate(pair[0].measuredAt, locale)}
                    </th>
                    <th scope="col" className="py-1 text-right font-semibold">
                      {formatDate(pair[1].measuredAt, locale)}
                    </th>
                    <th scope="col" className="py-1 text-right font-semibold">
                      {t("scanDetail.delta")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {SCAN_FIELDS.filter((f) => COMPARED.includes(f.key)).map((field) => {
                    const a = pair[0][field.key];
                    const b = pair[1][field.key];
                    if (a === null || b === null) return null;
                    return (
                      <tr key={field.key} className="border-t border-sen-border-subtle">
                        <th scope="row" className="py-1 font-normal text-sen-fg-muted">
                          {t(field.label)}
                        </th>
                        <td className="py-1 text-right tabular-nums">
                          {format(field, a, unit, locale)}
                        </td>
                        <td className="py-1 text-right tabular-nums">
                          {format(field, b, unit, locale)}
                        </td>
                        <td className="py-1 text-right font-medium tabular-nums">
                          {signed(format(field, Math.abs(b - a), unit, locale), b - a)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </>
        )}
      </section>

      {confirming ? (
        <div className="flex flex-col gap-3 rounded-sen-md border border-sen-border-subtle p-3">
          <p>{t("scanDetail.deleteConfirm")}</p>
          <div className="flex gap-2">
            <Button
              onClick={() => {
                // The page unmounts once the report is gone; navigate after the write.
                remove.mutateAsync(scan.id).then(
                  () => void navigate({ to: "/body/scans" }),
                  () => undefined,
                );
              }}
            >
              {t("scanDetail.delete")}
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
          {t("scanDetail.delete")}
        </Button>
      )}
    </section>
  );
}
