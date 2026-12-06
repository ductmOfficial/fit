import { Link } from "@tanstack/react-router";
import { ListChecksIcon, PencilIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useTemplates } from "../db/queries";
import { IconTile } from "./fitness";
import { CARD } from "./metrics";
import { useT } from "../i18n/translate";
import { exerciseName } from "../lib/exercise";
import { usePreferences } from "../lib/preferences";

export interface TemplateListProps {
  /** Extra actions for a template, such as starting a workout from it. */
  readonly actions?: (templateId: string) => ReactNode;
}

/** The user's templates on the Today page, each with its exercises and an edit link. */
export function TemplateList({ actions }: TemplateListProps) {
  const t = useT();
  const { locale } = usePreferences();
  const templates = useTemplates();
  return (
    <section aria-labelledby="templates-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="templates-title" className="text-lg font-semibold">
          {t("templates.title")}
        </h2>
        <Link
          to="/templates/new"
          className="inline-flex min-h-11 items-center gap-1 rounded-sen-md px-3 font-medium text-sen-accent-text underline-offset-4 hover:underline"
        >
          <PlusIcon aria-hidden="true" className="size-4" />
          {t("templates.new")}
        </Link>
      </div>
      {templates.isSuccess && templates.data.length === 0 && (
        <p className={`p-4 text-sen-fg-muted ${CARD}`}>{t("templates.empty")}</p>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {templates.data?.map((template) => (
          <li key={template.id} className={`flex flex-col justify-between gap-3 p-4 ${CARD}`}>
            <div className="flex items-start gap-3">
              <IconTile icon={ListChecksIcon} tone="lime" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{template.name}</span>
                <span className="text-sen-sm text-sen-fg-muted">
                  {template.items.length === 0
                    ? t("template.noExercises")
                    : template.items.map((i) => exerciseName(i.exercise, locale)).join(" · ")}
                </span>
              </div>
              <Link
                to="/templates/$templateId"
                params={{ templateId: template.id }}
                aria-label={t("templates.edit", { name: template.name })}
                className="flex size-11 shrink-0 items-center justify-center rounded-sen-full text-sen-fg-muted hover:bg-sen-surface-hover"
              >
                <PencilIcon aria-hidden="true" className="size-5" />
              </Link>
            </div>
            {actions?.(template.id)}
          </li>
        ))}
      </ul>
    </section>
  );
}
