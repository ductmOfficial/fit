import { DEFAULT_SETTINGS, REVIEW_CONTEXT_MAX, saveSettings } from "@fit/db";
import { Button, Select, SelectItem } from "@ductmofficial/sen-ui";
import { CopyIcon, DownloadIcon, FileTextIcon, NotebookPenIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { Card, PageTitle } from "../components/fitness";
import {
  useBodyWeights,
  useDbMutation,
  useFinishedWorkouts,
  useReadings,
  useScans,
  useSettings,
  useTapeDays,
  useTemplates,
} from "../db/queries";
import { useT } from "../i18n/translate";
import { toLocalDay } from "../lib/day";
import { downloadFile } from "../lib/download";
import { usePreferences } from "../lib/preferences";
import { REVIEW_PERIODS, reviewText, type ReviewPeriod } from "../lib/review";

const FIELD =
  "w-full rounded-sen-md border border-sen-border bg-[var(--fit-card)] px-3 py-2 text-sen-sm text-sen-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sen-focus-ring";

const periodKey = (weeks: ReviewPeriod) => (weeks === null ? "all" : String(weeks));

/** The user's goals and background, saved with the settings. */
function ContextCard({ saved }: { readonly saved: string }) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState(saved);
  const save = useDbMutation((db, reviewContext: string) => saveSettings(db, { reviewContext }));
  return (
    <Card id={`${id}-title`} icon={NotebookPenIcon} tone="lime" title={t("review.contextTitle")}>
      <p id={`${id}-help`} className="text-sen-sm text-sen-fg-muted">
        {t("review.contextHelp")}
      </p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-text`} className="text-sen-sm font-medium">
          {t("review.contextLabel")}
        </label>
        <textarea
          id={`${id}-text`}
          aria-describedby={`${id}-help ${id}-count`}
          rows={5}
          maxLength={REVIEW_CONTEXT_MAX}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            save.reset();
          }}
          className={FIELD}
        />
        <p id={`${id}-count`} className="text-sen-xs text-sen-fg-muted tabular-nums">
          {t("review.contextCount", { count: text.length, max: REVIEW_CONTEXT_MAX })}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          disabled={text === saved || save.isPending}
          onClick={() => {
            save.mutate(text);
          }}
        >
          {t("review.contextSave")}
        </Button>
        <p role="status" className="text-sen-sm text-sen-fg-muted">
          {save.isSuccess && t("review.contextSaved")}
        </p>
      </div>
    </Card>
  );
}

/**
 * Builds a summary of training and measurements with a request for review, to copy into an
 * assistant of the user's choice. Nothing leaves the device from here.
 */
export function ReviewPage() {
  const t = useT();
  const id = useId();
  const { locale } = usePreferences();
  const settings = useSettings();
  const workouts = useFinishedWorkouts();
  const templates = useTemplates();
  const weights = useBodyWeights();
  const scans = useScans();
  const readings = useReadings();
  const tape = useTapeDays();
  const [weeks, setWeeks] = useState<ReviewPeriod>(12);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const queries = [settings, workouts, templates, weights, scans, readings, tape];
  const ready = queries.every((q) => q.isSuccess);
  const current = settings.data ?? DEFAULT_SETTINGS;

  const text = useMemo(
    () =>
      ready
        ? reviewText(
            {
              now: new Date(),
              weeks,
              unit: current.unit,
              locale,
              context: current.reviewContext,
              workouts: workouts.data ?? [],
              templates: templates.data ?? [],
              bodyWeights: weights.data ?? [],
              scans: scans.data ?? [],
              readings: readings.data ?? [],
              tapeDays: tape.data ?? [],
            },
            t,
          )
        : "",
    [
      t,
      ready,
      weeks,
      locale,
      current,
      workouts.data,
      templates.data,
      weights.data,
      scans.data,
      readings.data,
      tape.data,
    ],
  );

  const copyText = () => {
    navigator.clipboard.writeText(text).then(
      () => {
        setCopy("copied");
      },
      () => {
        setCopy("failed");
      },
    );
  };

  return (
    <section aria-labelledby="review-title" className="flex max-w-3xl flex-col gap-4">
      <PageTitle id="review-title" eyebrow={t("review.eyebrow")} title={t("review.title")} />
      <p className="text-sen-fg-muted">{t("review.intro")}</p>
      {settings.isSuccess && <ContextCard saved={current.reviewContext} />}
      <Card id={`${id}-summary`} icon={FileTextIcon} title={t("review.summaryTitle")}>
        <Select
          label={t("review.period")}
          value={periodKey(weeks)}
          onChange={(key) => {
            setWeeks(REVIEW_PERIODS.find((w) => periodKey(w) === key) ?? 12);
            setCopy("idle");
          }}
        >
          {REVIEW_PERIODS.map((w) => (
            <SelectItem key={periodKey(w)} id={periodKey(w)}>
              {t(`review.period.${periodKey(w)}` as "review.period.all")}
            </SelectItem>
          ))}
        </Select>
        {!ready && <p role="status">{t("review.loading")}</p>}
        {ready && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" onClick={copyText}>
                <CopyIcon aria-hidden="true" className="size-4" />
                {t("review.copy")}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  downloadFile(`fit-review-${toLocalDay(new Date())}.md`, text, "text/markdown");
                }}
              >
                <DownloadIcon aria-hidden="true" className="size-4" />
                {t("review.download")}
              </Button>
              <p role="status" className="text-sen-sm text-sen-fg-muted">
                {copy === "copied" && t("review.copied")}
              </p>
            </div>
            {copy === "failed" && (
              <p role="alert" className="text-sen-sm">
                {t("review.copyFailed")}
              </p>
            )}
            <p className="text-sen-sm text-sen-fg-muted">{t("review.privacy")}</p>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-text`} className="text-sen-sm font-medium">
                {t("review.preview")}
              </label>
              <textarea
                id={`${id}-text`}
                readOnly
                rows={18}
                value={text}
                className={`${FIELD} font-mono`}
              />
            </div>
          </>
        )}
      </Card>
    </section>
  );
}
