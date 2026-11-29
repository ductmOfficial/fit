import type { Exercise } from "@fit/db";
import { TextField } from "@ductmofficial/sen-ui";
import { useMemo, useState } from "react";

import { useT } from "../i18n/translate";
import { exerciseName } from "../lib/exercise";
import { usePreferences } from "../lib/preferences";
import { matchesQuery } from "../lib/search";

export interface LibraryListProps {
  readonly exercises: readonly Exercise[];
}

/** Searchable list of exercises, sorted by the name shown in the current language. */
export function LibraryList({ exercises }: LibraryListProps) {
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
      <ul className="divide-y divide-sen-border-subtle rounded-sen-lg border border-sen-border-subtle">
        {visible.map(({ exercise, name }) => (
          <li key={exercise.id} className="flex flex-col gap-0.5 px-4 py-3">
            <span className="font-medium">{name}</span>
            <span className="text-sen-sm text-sen-fg-muted">
              {t(`equipment.${exercise.equipment}`)} · {t(`muscle.${exercise.muscleGroup}`)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
