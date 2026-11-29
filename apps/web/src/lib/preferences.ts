import { useSyncExternalStore } from "react";

export const THEMES = ["system", "light", "dark"] as const;
export const LOCALES = ["en", "vi"] as const;
export type Theme = (typeof THEMES)[number];
export type Locale = (typeof LOCALES)[number];

export interface Preferences {
  readonly theme: Theme;
  readonly locale: Locale;
}

/** Device preferences live in localStorage: they are not synced between devices (SPEC §5). */
export const PREFERENCES_KEY = "fit:prefs";

const THEME_COLORS = { light: "#ffffff", dark: "#18181b" } as const;

/** Vietnamese when the browser lists it, English otherwise. */
export function defaultLocale(languages: readonly string[]): Locale {
  return languages.some((l) => l.toLowerCase().startsWith("vi")) ? "vi" : "en";
}

function isOneOf<T extends string>(options: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

function read(): Preferences {
  const fallback: Preferences = { theme: "system", locale: defaultLocale(navigator.languages) };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? "{}") as Record<
      string,
      unknown
    >;
    return {
      theme: isOneOf(THEMES, saved.theme) ? saved.theme : fallback.theme,
      locale: isOneOf(LOCALES, saved.locale) ? saved.locale : fallback.locale,
    };
  } catch {
    // Storage can be unavailable (private mode) or hold something else; use the defaults.
    return fallback;
  }
}

let current: Preferences = read();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function getPreferences(): Preferences {
  return current;
}

/** Re-reads storage, for example after another tab changed the preferences. */
export function reloadPreferences(): void {
  current = read();
  emit();
}

export function setPreferences(patch: Partial<Preferences>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(current));
  } catch {
    // Keep the choice for this session even if it cannot be saved.
  }
  emit();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === PREFERENCES_KEY) reloadPreferences();
  });
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, getPreferences);
}

export function resolveTheme(theme: Theme, systemDark: boolean): "light" | "dark" {
  if (theme === "system") return systemDark ? "dark" : "light";
  return theme;
}

/** Sets `data-theme` on <html> (Sen UI reads it) and the browser chrome colour. */
export function applyTheme(theme: Theme, systemDark: boolean): void {
  const resolved = resolveTheme(theme, systemDark);
  document.documentElement.dataset.theme = resolved;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", THEME_COLORS[resolved]);
}
