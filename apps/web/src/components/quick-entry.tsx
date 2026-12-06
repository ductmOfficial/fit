import { toGrams } from "@fit/core";
import {
  BODY_WEIGHT_RANGE_G,
  createReading,
  DEFAULT_SETTINGS,
  InvalidInputError,
  saveBodyWeight,
} from "@fit/db";
import { Button } from "@ductmofficial/sen-ui";
import { useState, type SubmitEvent } from "react";

import { useDbMutation, useSettings } from "../db/queries";
import { useT } from "../i18n/translate";
import { toLocalDay } from "../lib/day";
import { formatLoad, parseDecimal } from "../lib/format";
import { usePreferences } from "../lib/preferences";
import { NumberInput, parseWhole } from "./number-input";

/** Today's body weight in one field; it replaces any weight already saved for today. */
export function QuickWeight() {
  const t = useT();
  const { locale } = usePreferences();
  const unit = (useSettings().data ?? DEFAULT_SETTINGS).unit;
  const [weight, setWeight] = useState("");
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const save = useDbMutation(async (db, grams: number) => {
    await saveBodyWeight(db, toLocalDay(new Date()), grams);
  });
  const show = (grams: number) => formatLoad(grams, unit, locale);

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = parseDecimal(weight);
    const grams = value === null ? null : toGrams(value, unit);
    if (grams === null || grams < BODY_WEIGHT_RANGE_G.min || grams > BODY_WEIGHT_RANGE_G.max) {
      setError(
        t("body.invalid", {
          min: show(BODY_WEIGHT_RANGE_G.min),
          max: show(BODY_WEIGHT_RANGE_G.max),
        }),
      );
      setSaved(undefined);
      return;
    }
    setError(undefined);
    save.mutate(grams, {
      onSuccess: () => {
        setWeight("");
        setSaved(t("metrics.savedWeight", { weight: show(grams) }));
      },
    });
  };

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-labelledby="quick-weight"
      className="flex flex-col gap-2"
    >
      <h3 id="quick-weight" className="text-sen-sm font-semibold">
        {t("metrics.quickWeight")}
      </h3>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <NumberInput
          label={t("body.weight", { unit })}
          value={weight}
          decimal
          error={error}
          onChange={setWeight}
        />
        <Button type="submit" className="min-h-11" disabled={save.isPending}>
          {t("metrics.save")}
        </Button>
      </div>
      <p role="status" className="text-sen-sm text-[var(--fit-good)] empty:hidden">
        {saved}
      </p>
    </form>
  );
}

type Field = "systolic" | "diastolic" | "pulse";

/** A home blood pressure reading taken now: the routine one, so no place or time to pick. */
export function QuickPressure() {
  const t = useT();
  const [values, setValues] = useState<Record<Field, string>>({
    systolic: "",
    diastolic: "",
    pulse: "",
  });
  const [errorField, setErrorField] = useState<string | null>(null);
  const [saved, setSaved] = useState<string>();
  const save = useDbMutation(async (db, input: Parameters<typeof createReading>[1]) =>
    createReading(db, input),
  );
  const set = (field: Field) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
  };
  const invalid = (field: Field) =>
    errorField === field || (errorField === "unknown" && field === "systolic")
      ? t("bp.invalid")
      : undefined;

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const systolic = parseWhole(values.systolic);
    const diastolic = parseWhole(values.diastolic);
    if (systolic === null || diastolic === null) {
      setErrorField(systolic === null ? "systolic" : "diastolic");
      setSaved(undefined);
      return;
    }
    setErrorField(null);
    save
      .mutateAsync({
        measuredAt: new Date(),
        systolic,
        diastolic,
        pulse: parseWhole(values.pulse),
        location: "home",
        device: null,
        minutesSinceCaffeine: null,
        arm: null,
        scanId: null,
        note: null,
      })
      .then(
        () => {
          setValues({ systolic: "", diastolic: "", pulse: "" });
          setSaved(t("metrics.savedBp", { systolic, diastolic }));
        },
        (error: unknown) => {
          setErrorField(error instanceof InvalidInputError ? error.field : "unknown");
          setSaved(undefined);
        },
      );
  };

  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby="quick-bp" className="flex flex-col gap-2">
      <h3 id="quick-bp" className="text-sen-sm font-semibold">
        {t("metrics.quickBp")}
      </h3>
      <div className="grid grid-cols-3 items-start gap-2">
        <NumberInput
          label={t("metrics.quickSystolic")}
          value={values.systolic}
          error={invalid("systolic")}
          onChange={set("systolic")}
        />
        <NumberInput
          label={t("metrics.quickDiastolic")}
          value={values.diastolic}
          error={invalid("diastolic")}
          onChange={set("diastolic")}
        />
        <NumberInput
          label={t("metrics.quickPulse")}
          value={values.pulse}
          error={invalid("pulse")}
          onChange={set("pulse")}
        />
      </div>
      <Button type="submit" className="min-h-11" disabled={save.isPending}>
        {t("metrics.saveReading")}
      </Button>
      <p role="status" className="text-sen-sm text-[var(--fit-good)] empty:hidden">
        {saved}
      </p>
    </form>
  );
}
