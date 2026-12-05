import { DEFAULT_SETTINGS } from "@fit/db";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, PlusIcon } from "lucide-react";

import { BodyNav } from "../components/body-nav";
import { useScans, useSettings } from "../db/queries";
import { useT } from "../i18n/translate";
import { formatClockTime, formatDate, formatLoad } from "../lib/format";
import { usePreferences } from "../lib/preferences";

export function ScansPage() {
  const t = useT();
  const { locale } = usePreferences();
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const scans = useScans();
  const load = (g: number | null) => (g === null ? "—" : formatLoad(g, unit, locale));

  return (
    <section aria-labelledby="scans-title" className="flex flex-col gap-4">
      <BodyNav />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="scans-title" className="text-2xl font-semibold">
          {t("scans.title")}
        </h1>
        <Link
          to="/body/scans/new"
          className="inline-flex min-h-11 items-center gap-1 rounded-sen-md bg-sen-accent px-4 font-semibold text-sen-on-accent no-underline hover:bg-sen-accent-hover"
        >
          <PlusIcon aria-hidden="true" className="size-4" />
          {t("scans.add")}
        </Link>
      </div>
      <p className="text-sen-sm text-sen-fg-muted">{t("scans.intro")}</p>
      {scans.isPending && <p role="status">{t("library.loading")}</p>}
      {scans.isSuccess && scans.data.length === 0 && (
        <p className="text-sen-fg-muted">{t("scans.empty")}</p>
      )}
      {scans.data && scans.data.length > 0 && (
        <ul className="divide-y divide-sen-border-subtle rounded-sen-lg border border-sen-border-subtle">
          {scans.data.map((scan) => (
            <li key={scan.id}>
              <Link
                to="/body/scans/$scanId"
                params={{ scanId: scan.id }}
                className="flex items-center gap-3 px-4 py-3 no-underline hover:bg-sen-surface-hover"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">
                    {formatDate(scan.measuredAt, locale)},{" "}
                    {formatClockTime(scan.measuredAt, locale)}
                  </span>
                  <span className="text-sen-sm text-sen-fg-muted">
                    {t("scans.row", {
                      weight: load(scan.weightG),
                      fat: load(scan.fatMassG),
                      muscle: load(scan.smmG),
                    })}
                  </span>
                </div>
                <ChevronRightIcon aria-hidden="true" className="size-5 text-sen-fg-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
