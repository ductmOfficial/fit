import { startWorkout } from "@fit/db";
import { Button } from "@ductmofficial/sen-ui";
import { Link, useNavigate } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";

import { TemplateList } from "../components/template-list";
import { useActiveWorkout, useDbMutation, useTemplates } from "../db/queries";
import { useT } from "../i18n/translate";
import { isDemo } from "../lib/demo";
import { formatClockTime } from "../lib/format";
import { usePreferences } from "../lib/preferences";

export function TodayPage() {
  const t = useT();
  const { locale } = usePreferences();
  const navigate = useNavigate();
  const active = useActiveWorkout();
  const templates = useTemplates();
  const start = useDbMutation(async (db, templateId: string | undefined) =>
    startWorkout(db, { templateId }),
  );
  const begin = (templateId?: string) => {
    start.mutate(templateId, { onSuccess: () => void navigate({ to: "/workout" }) });
  };
  const inProgress = active.data ?? null;
  const fresh = !isDemo() && templates.isSuccess && templates.data.length === 0 && !inProgress;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="today-title" className="flex flex-col gap-3">
        <h1 id="today-title" className="text-2xl font-semibold">
          {t("today.title")}
        </h1>
        {inProgress ? (
          <div className="flex flex-col gap-3 rounded-sen-lg border-2 border-sen-accent p-4">
            <div>
              <p className="font-semibold">{t("today.inProgress")}</p>
              <p className="text-sen-sm text-sen-fg-muted">
                {t("today.startedAt", {
                  time: formatClockTime(inProgress.workout.startedAt, locale),
                })}
              </p>
            </div>
            <Link
              to="/workout"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-sen-md bg-sen-accent px-4 font-semibold text-sen-on-accent hover:bg-sen-accent-hover"
            >
              <PlayIcon aria-hidden="true" className="size-5" />
              {t("today.resume")}
            </Link>
          </div>
        ) : (
          <>
            <p className="text-sen-fg-muted">{t("today.empty")}</p>
            <Button
              className="min-h-12"
              disabled={start.isPending || active.isPending}
              onClick={() => {
                begin();
              }}
            >
              <PlayIcon aria-hidden="true" className="size-5" />
              {t("today.startEmpty")}
            </Button>
          </>
        )}
      </section>
      {fresh && (
        <p className="text-sen-sm text-sen-fg-muted">
          {t("demo.invite")}{" "}
          {/* A full page load: the demo database is chosen when the app starts. */}
          <a href="/?demo" className="text-sen-accent-text underline">
            {t("demo.try")}
          </a>
        </p>
      )}
      <TemplateList
        actions={
          inProgress
            ? undefined
            : (templateId) => {
                const name = templates.data?.find((tpl) => tpl.id === templateId)?.name ?? "";
                return (
                  <Button
                    className="min-h-12"
                    disabled={start.isPending || active.isPending}
                    onClick={() => {
                      begin(templateId);
                    }}
                  >
                    <PlayIcon aria-hidden="true" className="size-5" />
                    {t("today.start", { name })}
                  </Button>
                );
              }
        }
      />
    </div>
  );
}
