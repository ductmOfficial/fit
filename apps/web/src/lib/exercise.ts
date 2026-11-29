import { findBuiltinExercise, type Exercise } from "@fit/db";

import type { Locale } from "./preferences";

/**
 * The name to show. A built-in exercise is shown in the current language until the user
 * renames it; a renamed or custom exercise shows its stored name.
 */
export function exerciseName(exercise: Pick<Exercise, "builtinKey" | "name">, locale: Locale) {
  const builtin = findBuiltinExercise(exercise.builtinKey);
  if (builtin?.name.en === exercise.name) return builtin.name[locale];
  return exercise.name;
}
