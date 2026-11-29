import { useCallback } from "react";

import { usePreferences, type Locale } from "../lib/preferences";
import { MESSAGES, type MessageKey } from "./messages";

export type Vars = Readonly<Record<string, string | number>>;

/** The message for `key` in `locale`, with `{name}` placeholders filled from `vars`. */
export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  const message: string = MESSAGES[locale][key];
  if (!vars) return message;
  return message.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in vars ? String(vars[name]) : placeholder,
  );
}

/** A `t` function bound to the current language. */
export function useT() {
  const { locale } = usePreferences();
  return useCallback((key: MessageKey, vars?: Vars) => translate(locale, key, vars), [locale]);
}
