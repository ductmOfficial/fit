import {
  EQUIPMENT,
  EXERCISE_KINDS,
  EXERCISE_NAME_MAX,
  ExerciseInUseError,
  MUSCLE_GROUPS,
  createExercise,
  deleteExercise,
  setExerciseArchived,
  updateExercise,
  type Equipment,
  type Exercise,
  type ExerciseKind,
  type MuscleGroup,
} from "@fit/db";
import {
  Button,
  Dialog,
  DialogActions,
  Select,
  SelectItem,
  TextField,
} from "@ductmofficial/sen-ui";
import { useState, type SubmitEvent } from "react";

import { useDbMutation } from "../db/queries";
import { useT } from "../i18n/translate";
import { exerciseName } from "../lib/exercise";
import { usePreferences } from "../lib/preferences";

export interface ExerciseDialogProps {
  /** The exercise to edit, or `null` to create one. */
  readonly exercise: Exercise | null;
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

interface Draft {
  name: string;
  equipment: Equipment;
  muscleGroup: MuscleGroup;
  kind: ExerciseKind;
}

/** Creates or edits an exercise; editing also archives, restores and deletes. */
export function ExerciseDialog({ exercise, isOpen, onClose }: ExerciseDialogProps) {
  const t = useT();
  return (
    <Dialog
      title={exercise ? t("exercise.edit") : t("exercise.new")}
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {/* Mounted per open, so the form starts from the exercise every time. */}
      {isOpen && <ExerciseForm exercise={exercise} onClose={onClose} />}
    </Dialog>
  );
}

function ExerciseForm({ exercise, onClose }: Omit<ExerciseDialogProps, "isOpen">) {
  const t = useT();
  const { locale } = usePreferences();
  const shownName = exercise ? exerciseName(exercise, locale) : "";
  const [draft, setDraft] = useState<Draft>({
    name: shownName,
    equipment: exercise?.equipment ?? "barbell",
    muscleGroup: exercise?.muscleGroup ?? "chest",
    kind: exercise?.kind ?? "strength",
  });
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const save = useDbMutation(async (db, value: Draft) => {
    if (!exercise) {
      await createExercise(db, value);
      return;
    }
    // A built-in shown in Vietnamese keeps its stored English name unless the user renamed it.
    const { name, ...rest } = value;
    await updateExercise(db, exercise.id, name === shownName ? rest : value);
  });
  const archive = useDbMutation(async (db, archived: boolean) => {
    if (exercise) await setExerciseArchived(db, exercise.id, archived);
  });
  const remove = useDbMutation(async (db, id: string) => {
    await deleteExercise(db, id);
  });

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = draft.name.trim();
    const error =
      name.length === 0
        ? t("exercise.nameRequired")
        : name.length > EXERCISE_NAME_MAX
          ? t("exercise.nameTooLong")
          : null;
    setNameError(error);
    if (error) return;
    save.mutate({ ...draft, name }, { onSuccess: onClose });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <TextField
        label={t("exercise.name")}
        value={draft.name}
        error={nameError}
        autoComplete="off"
        onChange={(event) => {
          setDraft({ ...draft, name: event.target.value });
        }}
      />
      <Select
        label={t("exercise.equipment")}
        value={draft.equipment}
        onChange={(key) => {
          setDraft({ ...draft, equipment: key as Equipment });
        }}
      >
        {EQUIPMENT.map((e) => (
          <SelectItem key={e} id={e}>
            {t(`equipment.${e}`)}
          </SelectItem>
        ))}
      </Select>
      <Select
        label={t("exercise.muscleGroup")}
        value={draft.muscleGroup}
        onChange={(key) => {
          setDraft({ ...draft, muscleGroup: key as MuscleGroup });
        }}
      >
        {MUSCLE_GROUPS.map((m) => (
          <SelectItem key={m} id={m}>
            {t(`muscle.${m}`)}
          </SelectItem>
        ))}
      </Select>
      <Select
        label={t("exercise.kind")}
        value={draft.kind}
        onChange={(key) => {
          setDraft({ ...draft, kind: key as ExerciseKind });
        }}
      >
        {EXERCISE_KINDS.map((k) => (
          <SelectItem key={k} id={k}>
            {t(`exercise.kind.${k}`)}
          </SelectItem>
        ))}
      </Select>

      {(message ?? save.isError) && (
        <p role="alert" className="text-sen-sm text-sen-danger">
          {message ?? t("common.saveFailed")}
        </p>
      )}

      {exercise && confirmingDelete ? (
        <div className="flex flex-col gap-3 rounded-sen-md border border-sen-border-subtle p-3">
          <p>{t("exercise.deleteConfirm", { name: shownName })}</p>
          <div className="flex gap-2">
            <Button
              onClick={() => {
                remove.mutate(exercise.id, {
                  onSuccess: onClose,
                  onError: (error) => {
                    setConfirmingDelete(false);
                    setMessage(
                      error instanceof ExerciseInUseError
                        ? t("exercise.deleteInUse")
                        : t("common.saveFailed"),
                    );
                  },
                });
              }}
            >
              {t("exercise.delete")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setConfirmingDelete(false);
              }}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      ) : (
        exercise && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                archive.mutate(exercise.archivedAt === null, { onSuccess: onClose });
              }}
            >
              {exercise.archivedAt === null ? t("exercise.archive") : t("exercise.unarchive")}
            </Button>
            {exercise.builtinKey === null && (
              <Button
                variant="secondary"
                onClick={() => {
                  setMessage(null);
                  setConfirmingDelete(true);
                }}
              >
                {t("exercise.delete")}
              </Button>
            )}
          </div>
        )
      )}

      <DialogActions>
        <Button variant="secondary" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {t("common.save")}
        </Button>
      </DialogActions>
    </form>
  );
}
