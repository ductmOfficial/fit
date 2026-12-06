import { MEASUREMENTS, toGrams, type MassUnit } from "@fit/core";
import { DEFAULT_SETTINGS, LOAD_STEP_CHOICES, REMINDER_DAY_CHOICES, saveSettings } from "@fit/db";
import { Select, SelectItem } from "@ductmofficial/sen-ui";

import { BellIcon, PaletteIcon, SlidersHorizontalIcon } from "lucide-react";

import { Card, PageTitle } from "../components/fitness";
import { BackupSection } from "../components/backup-section";
import { SyncSection } from "../components/sync-section";
import { useDbMutation, useSettings } from "../db/queries";
import { useT } from "../i18n/translate";
import { formatLoad } from "../lib/format";
import { usePersistence } from "../lib/storage";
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
  const settings = useSettings().data ?? DEFAULT_SETTINGS;
  const save = useDbMutation(saveSettings);
  const unit = settings.unit;
  const persistence = usePersistence();
  return (
    <section aria-labelledby="settings-title" className="flex max-w-xl flex-col gap-4">
      <PageTitle id="settings-title" eyebrow={t("settings.eyebrow")} title={t("settings.title")} />
      <Card
        id="settings-training"
        icon={SlidersHorizontalIcon}
        tone="lime"
        title={t("settings.training")}
      >
        <Select
          label={t("settings.unit")}
          value={unit}
          onChange={(key) => {
            save.mutate({ unit: key as MassUnit });
          }}
        >
          {(["kg", "lb"] as const).map((u) => (
            <SelectItem key={u} id={u}>
              {t(`settings.unit.${u}`)}
            </SelectItem>
          ))}
        </Select>
        <Select
          label={t("settings.loadStep")}
          value={String(settings.loadStep[unit])}
          onChange={(key) => {
            save.mutate({ loadStep: { ...settings.loadStep, [unit]: Number(key) } });
          }}
        >
          {LOAD_STEP_CHOICES[unit].map((step) => (
            <SelectItem key={step} id={String(step)}>
              {formatLoad(toGrams(step, unit), unit, locale)}
            </SelectItem>
          ))}
        </Select>
      </Card>
      <Card id="settings-reminders" icon={BellIcon} tone="lime" title={t("settings.reminders")}>
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">{t("settings.reminders")}</legend>
          {MEASUREMENTS.map((measurement) => (
            <Select
              key={measurement}
              label={t(`settings.reminders.${measurement}`)}
              value={String(settings.reminderDays[measurement])}
              onChange={(key) => {
                save.mutate({
                  reminderDays: { ...settings.reminderDays, [measurement]: Number(key) },
                });
              }}
            >
              {REMINDER_DAY_CHOICES.map((days) => (
                <SelectItem key={days} id={String(days)}>
                  {days === 1
                    ? t("settings.reminders.day")
                    : t("settings.reminders.days", { days })}
                </SelectItem>
              ))}
            </Select>
          ))}
        </fieldset>
      </Card>
      <Card id="settings-look" icon={PaletteIcon} title={t("settings.look")}>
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
        {persistence && persistence !== "unknown" && (
          <p className="text-sen-sm text-sen-fg-muted">
            {persistence === "persistent" ? t("storage.persistent") : t("storage.bestEffort")}
          </p>
        )}
      </Card>
      <SyncSection />
      <BackupSection />
    </section>
  );
}
