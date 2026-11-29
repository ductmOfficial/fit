import { displayMass, rpeFromTenths, toGrams, type MassUnit } from "@fit/core";
import { removeSet, updateSet, type SetEntry } from "@fit/db";
import { Button, Checkbox, Dialog, DialogActions, Select, SelectItem } from "@ductmofficial/sen-ui";
import { useState, type SubmitEvent } from "react";

import { useDbMutation } from "../db/queries";
import { useT } from "../i18n/translate";
import { parseDecimal } from "../lib/format";
import { NumberInput, parseWhole } from "./number-input";

/** RPE choices: none, then 5 to 10 in half steps, stored as tenths. */
const RPE_CHOICES = Array.from({ length: 11 }, (_, i) => 50 + i * 5);

export interface SetDialogProps {
  readonly set: SetEntry | null;
  readonly number: number;
  readonly unit: MassUnit;
  readonly onClose: () => void;
}

/** Edits every field of a set: exact load, reps, RPE and warm-up, or removes it. */
export function SetDialog({ set, number, unit, onClose }: SetDialogProps) {
  const t = useT();
  return (
    <Dialog
      title={t("set.editTitle", { number })}
      isOpen={set !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {set && <SetForm set={set} unit={unit} onClose={onClose} />}
    </Dialog>
  );
}

function SetForm({ set, unit, onClose }: { set: SetEntry; unit: MassUnit; onClose: () => void }) {
  const t = useT();
  const [load, setLoad] = useState(() => String(displayMass(set.weightG, unit)));
  const [reps, setReps] = useState(String(set.reps));
  const [rpe, setRpe] = useState(set.rpeX10 === null ? "none" : String(set.rpeX10));
  const [warmup, setWarmup] = useState(set.kind === "warmup");
  const [errors, setErrors] = useState<{ load?: string; reps?: string }>({});

  const save = useDbMutation(async (db, patch: Parameters<typeof updateSet>[2]) => {
    await updateSet(db, set.id, patch);
  }, "workout");
  const remove = useDbMutation(async (db) => {
    await removeSet(db, set.id);
  }, "workout");

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const loadValue = parseDecimal(load);
    const repsValue = parseWhole(reps);
    const next = {
      load: loadValue === null || loadValue < 0 ? t("set.invalidLoad") : undefined,
      reps: repsValue === null || repsValue > 999 ? t("set.invalidReps") : undefined,
    };
    setErrors(next);
    if (next.load || next.reps || loadValue === null || repsValue === null) return;
    save.mutate(
      {
        weightG: toGrams(loadValue, unit),
        reps: repsValue,
        rpeX10: rpe === "none" ? null : Number(rpe),
        kind: warmup ? "warmup" : "working",
      },
      { onSuccess: onClose },
    );
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <NumberInput
          label={t("set.load", { unit })}
          value={load}
          decimal
          error={errors.load}
          onChange={setLoad}
        />
        <NumberInput
          label={t("set.repsField")}
          value={reps}
          error={errors.reps}
          onChange={setReps}
        />
      </div>
      <Select
        label={t("set.rpe")}
        value={rpe}
        onChange={(key) => {
          setRpe(String(key));
        }}
      >
        {[
          <SelectItem key="none" id="none">
            {t("set.rpeNone")}
          </SelectItem>,
          ...RPE_CHOICES.map((tenths) => (
            <SelectItem key={tenths} id={String(tenths)}>
              {String(rpeFromTenths(tenths))}
            </SelectItem>
          )),
        ]}
      </Select>
      <Checkbox isSelected={warmup} onChange={setWarmup}>
        {t("set.warmup")}
      </Checkbox>
      <Button
        variant="secondary"
        className="self-start"
        onClick={() => {
          remove.mutate(undefined, { onSuccess: onClose });
        }}
      >
        {t("set.remove")}
      </Button>
      <DialogActions>
        <Button variant="secondary" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button type="submit">{t("common.save")}</Button>
      </DialogActions>
    </form>
  );
}
