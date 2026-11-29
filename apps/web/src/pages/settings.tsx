import { Select, SelectItem } from "@ductmofficial/sen-ui";

import { useT } from "../i18n/translate";
import {
  LOCALES,
  THEMES,
  setPreferences,
  usePreferences,
  type Locale,
  type Theme,
} from "../lib/preferences";

/** Each language is named in itself, so it can be found whatever the current language is. */
const LANGUAGE_NAMES: Readonly<Record<Locale, string>> = { en: "English", vi: "Tiếng Việt" };

export function SettingsPage() {
  const t = useT();
  const { locale, theme } = usePreferences();
  return (
    <section aria-labelledby="settings-title" className="flex max-w-sm flex-col gap-6">
      <h1 id="settings-title" className="text-2xl font-semibold">
        {t("settings.title")}
      </h1>
      <Select
        label={t("settings.language")}
        value={locale}
        onChange={(key) => {
          setPreferences({ locale: key as Locale });
        }}
      >
        {LOCALES.map((l) => (
          <SelectItem key={l} id={l} lang={l}>
            {LANGUAGE_NAMES[l]}
          </SelectItem>
        ))}
      </Select>
      <Select
        label={t("settings.theme")}
        value={theme}
        onChange={(key) => {
          setPreferences({ theme: key as Theme });
        }}
      >
        {THEMES.map((th) => (
          <SelectItem key={th} id={th}>
            {t(`settings.theme.${th}`)}
          </SelectItem>
        ))}
      </Select>
    </section>
  );
}
