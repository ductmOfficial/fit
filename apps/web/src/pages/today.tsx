import { TemplateList } from "../components/template-list";
import { useT } from "../i18n/translate";

export function TodayPage() {
  const t = useT();
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="today-title" className="flex flex-col gap-3">
        <h1 id="today-title" className="text-2xl font-semibold">
          {t("today.title")}
        </h1>
        <p className="text-sen-fg-muted">{t("today.empty")}</p>
      </section>
      <TemplateList />
    </div>
  );
}
