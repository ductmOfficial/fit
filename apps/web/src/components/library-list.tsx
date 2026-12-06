import type { Exercise } from "@fit/db";
import { TextField } from "@ductmofficial/sen-ui";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, PencilIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { useT } from "../i18n/translate";
import { CARD } from "./metrics";
import { exerciseName } from "../lib/exercise";
import { usePreferences } from "../lib/preferences";
import { matchesQuery } from "../lib/search";

export interface LibraryListProps {
  readonly exercises: readonly Exercise[];
  /** Called with the exercise whose edit button was pressed. */
  readonly onEdit?: (exercise: Exercise) => void;
}

/** Searchable list of exercises, sorted by the name shown in the current language. */
export function LibraryList({ exercises, onEdit }: LibraryListProps) {
  const t = useT();
  const { locale } = usePreferences();
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const collator = new Intl.Collator(locale);
    return exercises
      .map((exercise) => ({ exercise, name: exerciseName(exercise, locale) }))
      .sort((a, b) => collator.compare(a.name, b.name));
  }, [exercises, locale]);

  // English names stay searchable in Vietnamese: many lifters use them.
  const visible = rows.filter(({ exercise, name }) => matchesQuery(query, [name, exercise.name]));

  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={t("library.search")}
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <p role="status" className="text-sen-sm text-sen-fg-muted">
        {visible.length === 0
          ? t("library.noMatch", { query: query.trim() })
          : t("library.count", { count: visible.length })}
      </p>
      <ul className={`divide-y divide-[var(--fit-line)] overflow-hidden ${CARD}`}>
        {visible.map(({ exercise, name }) => (
          <li
            key={exercise.id}
            className="relative flex items-center gap-3 px-4 py-3 hover:bg-[var(--fit-row-hover)] md:px-5"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Link
                to="/library/$exerciseId"
                params={{ exerciseId: exercise.id }}
                aria-label={t("library.open", { name })}
                className="font-semibold text-sen-fg no-underline after:absolute after:inset-0"
              >
                {name}
              </Link>
              <span className="text-sen-sm text-sen-fg-muted">
                {t(`equipment.${exercise.equipment}`)} · {t(`muscle.${exercise.muscleGroup}`)}
                {exercise.archivedAt !== null && ` · ${t("library.archived")}`}
              </span>
            </div>
            <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-sen-fg-muted" />
            {onEdit && (
              <button
                type="button"
                aria-label={t("library.edit", { name })}
                className="relative flex size-11 shrink-0 items-center justify-center rounded-sen-full text-sen-fg-muted hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring"
                onClick={() => {
                  onEdit(exercise);
                }}
              >
                <PencilIcon aria-hidden="true" className="size-5" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
