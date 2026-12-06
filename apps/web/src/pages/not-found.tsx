import { Link } from "@tanstack/react-router";

import { PageTitle } from "../components/fitness";
import { useT } from "../i18n/translate";

export function NotFoundPage() {
  const t = useT();
  return (
    <section aria-labelledby="not-found-title" className="flex flex-col gap-3">
      <PageTitle id="not-found-title" title={t("notFound.title")} />
      <Link to="/" className="text-sen-accent-text underline">
        {t("notFound.back")}
      </Link>
    </section>
  );
}
