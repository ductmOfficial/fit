import type { Exercise } from "@fit/db";
import { Dialog, TextField } from "@ductmofficial/sen-ui";
import { useMemo, useState } from "react";

import { useExercises } from "../db/queries";
import { useT } from "../i18n/translate";
import { exerciseName } from "../lib/exercise";
import { usePreferences } from "../lib/preferences";
import { matchesQuery } from "../lib/search";

export interface ExercisePickerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onPick: (exercise: Exercise) => void;
}

/** Picks one exercise from the library, with the same search as the library page. */
export function ExercisePicker({ isOpen, onClose, onPick }: ExercisePickerProps) {
  const t = useT();
  return (
    <Dialog
      title={t("picker.title")}
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {isOpen && <PickerList onPick={onPick} />}
    </Dialog>
  );
}

function PickerList({ onPick }: Pick<ExercisePickerProps, "onPick">) {
  const t = useT();
  const { locale } = usePreferences();
  const exercises = useExercises();
  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    const collator = new Intl.Collator(locale);
    return (exercises.data ?? [])
      .map((exercise) => ({ exercise, name: exerciseName(exercise, locale) }))
      .sort((a, b) => collator.compare(a.name, b.name));
  }, [exercises.data, locale]);
  const visible = rows.filter(({ exercise, name }) => matchesQuery(query, [name, exercise.name]));

  return (
    <div className="flex flex-col gap-3">
      <TextField
        label={t("picker.search")}
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <ul className="max-h-[50dvh] divide-y divide-sen-border-subtle overflow-y-auto rounded-sen-md border border-sen-border-subtle">
        {visible.map(({ exercise, name }) => (
          <li key={exercise.id}>
            <button
              type="button"
              className="flex min-h-12 w-full flex-col items-start px-3 py-2 text-left hover:bg-[var(--fit-row-hover)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sen-focus-ring"
              onClick={() => {
                onPick(exercise);
              }}
            >
              <span className="font-medium">{name}</span>
              <span className="text-sen-sm text-sen-fg-muted">
                {t(`equipment.${exercise.equipment}`)} · {t(`muscle.${exercise.muscleGroup}`)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
