import { LibraryList } from "../components/library-list";
import { useExercises } from "../db/queries";
import { useT } from "../i18n/translate";

export function LibraryPage() {
  const t = useT();
  const exercises = useExercises();
  return (
    <section aria-labelledby="library-title" className="flex flex-col gap-4">
      <h1 id="library-title" className="text-2xl font-semibold">
        {t("library.title")}
      </h1>
      {exercises.isPending ? (
        <p role="status">{t("library.loading")}</p>
      ) : exercises.isError ? (
        <p role="alert" className="text-sen-danger">
          {t("library.error")}
        </p>
      ) : (
        <LibraryList exercises={exercises.data} />
      )}
    </section>
  );
}
