import type { Exercise } from "@fit/db";
import { Button, Checkbox } from "@ductmofficial/sen-ui";
import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { ExerciseDialog } from "../components/exercise-dialog";
import { PageTitle } from "../components/fitness";
import { LibraryList } from "../components/library-list";
import { useExercises } from "../db/queries";
import { useT } from "../i18n/translate";

export function LibraryPage() {
  const t = useT();
  const [showArchived, setShowArchived] = useState(false);
  const exercises = useExercises(showArchived);
  // `undefined`: closed; `null`: creating; an exercise: editing it.
  const [editing, setEditing] = useState<Exercise | null | undefined>(undefined);

  return (
    <section aria-labelledby="library-title" className="flex flex-col gap-4">
      <PageTitle
        id="library-title"
        eyebrow={t("library.eyebrow")}
        title={t("library.title")}
        action={
          <Button
            className="font-bold"
            onClick={() => {
              setEditing(null);
            }}
          >
            <PlusIcon aria-hidden="true" className="size-4" />
            {t("library.add")}
          </Button>
        }
      />
      <Checkbox isSelected={showArchived} onChange={setShowArchived}>
        {t("library.showArchived")}
      </Checkbox>
      {exercises.isPending ? (
        <p role="status">{t("library.loading")}</p>
      ) : exercises.isError ? (
        <p role="alert" className="text-sen-danger">
          {t("library.error")}
        </p>
      ) : (
        <LibraryList exercises={exercises.data} onEdit={setEditing} />
      )}
      <ExerciseDialog
        exercise={editing ?? null}
        isOpen={editing !== undefined}
        onClose={() => {
          setEditing(undefined);
        }}
      />
    </section>
  );
}
