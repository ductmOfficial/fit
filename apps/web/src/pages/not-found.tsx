import { Link } from "@tanstack/react-router";

import { useT } from "../i18n/translate";

export function NotFoundPage() {
  const t = useT();
  return (
    <section aria-labelledby="not-found-title" className="flex flex-col gap-3">
      <h1 id="not-found-title" className="text-2xl font-semibold">
        {t("notFound.title")}
      </h1>
      <Link to="/" className="text-sen-accent-text underline">
        {t("notFound.back")}
      </Link>
    </section>
  );
}
