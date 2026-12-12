import { sessionRecords, stepLoad } from "@fit/core";
import {
  addExerciseToWorkout,
  addSet,
  discardWorkout,
  finishWorkout,
  getSet,
  removeExerciseFromWorkout,
  updateSet,
  DEFAULT_SETTINGS,
  type SetEntry,
  type WorkoutDetail,
  type WorkoutExerciseDetail,
} from "@fit/db";
import { Button } from "@ductmofficial/sen-ui";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CircleCheckIcon,
  DumbbellIcon,
  PlusIcon,
  TimerIcon,
  TrendingUpIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";

import { ExercisePicker } from "../components/exercise-picker";
import { Eyebrow, Hero, HeroStat, IconTile, PageTitle } from "../components/fitness";
import { CARD } from "../components/metrics";
import { RestTimerBar } from "../components/rest-timer";
import { SetDialog } from "../components/set-dialog";
import { SetRow } from "../components/set-row";
import { useActiveWorkout, useDbMutation, useSettings, useTemplates } from "../db/queries";
import { useT } from "../i18n/translate";
import { exerciseName } from "../lib/exercise";
import { formatClockTime, formatLoad } from "../lib/format";
import { usePreferences } from "../lib/preferences";
import { useNow } from "../lib/use-now";

/** Sets numbered within their kind: warm-ups W1, W2…, working sets 1, 2…. */
function numberSets(sets: readonly SetEntry[]): Map<string, number> {
  const counts = { warmup: 0, working: 0 };
  return new Map(sets.map((s) => [s.id, ++counts[s.kind]]));
}

export function WorkoutPage() {
  const t = useT();
  const active = useActiveWorkout();
  if (active.isPending) return <p role="status">{t("library.loading")}</p>;
  if (active.isError || active.data === null) {
    return (
      <section className="flex flex-col gap-3">
        <PageTitle title={t("workout.title")} />
        <p>{t("workout.none")}</p>
        <Link to="/today" className="text-sen-accent-text underline">
          {t("notFound.back")}
        </Link>
      </section>
    );
  }
  return <ActiveWorkout detail={active.data} />;
}

function ActiveWorkout({ detail }: { readonly detail: WorkoutDetail }) {
  const t = useT();
  const { locale } = usePreferences();
  const navigate = useNavigate();
  const settings = useSettings().data ?? DEFAULT_SETTINGS;
  const templates = useTemplates();
  const now = useNow(30_000);
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<{ set: SetEntry; number: number } | null>(null);
  const [confirm, setConfirm] = useState<"finish" | "discard" | null>(null);

  const { workout } = detail;
  const unit = settings.unit;
  const step = settings.loadStep[unit];
  const title =
    templates.data?.find((tpl) => tpl.id === workout.templateId)?.name ?? t("workout.title");
  const minutes = Math.max(0, Math.floor((now.getTime() - workout.startedAt.getTime()) / 60_000));
  const sets = detail.exercises.flatMap((e) => e.sets);
  const undone = sets.filter((s) => s.doneAt === null).length;

  const stepSet = useDbMutation(
    async (db, input: { setId: string; field: "weightG" | "reps"; direction: 1 | -1 }) => {
      // Read the stored value: earlier taps may not have reached the screen yet.
      const current = await getSet(db, input.setId);
      if (!current) return;
      await updateSet(
        db,
        input.setId,
        input.field === "weightG"
          ? { weightG: stepLoad(current.weightG, unit, step, input.direction) }
          : { reps: Math.max(0, current.reps + input.direction) },
      );
    },
    "workout",
  );
  const toggleDone = useDbMutation(async (db, set: SetEntry) => {
    await updateSet(db, set.id, { done: set.doneAt === null });
  }, "workout");
  const addSetTo = useDbMutation(async (db, itemId: string) => {
    await addSet(db, itemId);
  }, "workout");
  const addExercise = useDbMutation(async (db, exerciseId: string) => {
    await addExerciseToWorkout(db, workout.id, exerciseId);
  }, "workout");
  const removeExercise = useDbMutation(async (db, itemId: string) => {
    await removeExerciseFromWorkout(db, itemId);
  }, "workout");
  const finish = useDbMutation(async (db) => finishWorkout(db, workout.id), "workout");
  const discard = useDbMutation(async (db) => {
    await discardWorkout(db, workout.id);
  }, "workout");

  // The page unmounts as soon as the workout stops being active, and React Query skips `mutate`
  // callbacks of an unmounted component, so wait for the write and then leave.
  const leaveAfter = (write: Promise<unknown>) => {
    write.then(
      () => void navigate({ to: "/today" }),
      () => undefined,
    );
  };
  // A finished workout opens its summary; one with nothing done was discarded.
  const finishAndShow = () => {
    finish.mutateAsync(undefined).then(
      (result) =>
        void (result.discarded
          ? navigate({ to: "/today" })
          : navigate({ to: "/history/$workoutId", params: { workoutId: workout.id } })),
      () => undefined,
    );
  };

  const lastTime = (item: WorkoutExerciseDetail) =>
    item.previous.length === 0
      ? t("workout.firstTime")
      : t("workout.lastTime", {
          sets: item.previous
            .map((p) => `${formatLoad(p.weightG, unit, locale)} × ${String(p.reps)}`)
            .join(", "),
        });

  return (
    <div className="flex flex-col gap-4 xl:gap-6">
      <Hero labelledBy="workout-title">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow>{t("workout.eyebrow")}</Eyebrow>
          <h1
            id="workout-title"
            className="font-display text-[2.375rem] leading-none font-bold md:text-[3.25rem]"
          >
            {title}
          </h1>
          <p className="text-sen-sm text-[var(--fit-hero-muted)]">
            {t("workout.elapsed", { time: formatClockTime(workout.startedAt, locale), minutes })}
          </p>
        </div>
        <dl className="grid max-w-md grid-cols-2 gap-4">
          <HeroStat
            icon={TimerIcon}
            label={t("workout.elapsedLabel")}
            value={t("history.duration", { minutes })}
          />
          <HeroStat
            icon={CircleCheckIcon}
            label={t("workout.setsDone")}
            value={`${String(sets.length - undone)}/${String(sets.length)}`}
          />
        </dl>
      </Hero>

      {detail.exercises.length === 0 && (
        <p className={`p-4 text-sen-fg-muted ${CARD}`}>{t("workout.empty")}</p>
      )}

      {detail.exercises.map((item) => {
        const name = exerciseName(item.exercise, locale);
        const numbers = numberSets(item.sets);
        // Only done sets count, in order: a repeat of a new best is not a second record.
        const records = sessionRecords(
          item.sets.filter((s) => s.doneAt !== null),
          item.recordsBefore,
        );
        return (
          <article
            key={item.id}
            aria-labelledby={`exercise-${item.id}`}
            className={`flex flex-col gap-2 p-3 md:p-4 ${CARD}`}
          >
            <div className="flex items-start gap-3">
              <IconTile icon={DumbbellIcon} tone="muscle" />
              <div className="flex min-w-0 flex-1 flex-col">
                <h2 id={`exercise-${item.id}`} className="font-semibold">
                  {name}
                </h2>
                <p className="text-sen-sm text-sen-fg-muted">{lastTime(item)}</p>
                {item.progression && (
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sen-sm">
                    <span className="inline-flex items-center gap-1 rounded-sen-full bg-[var(--fit-nav-active-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--fit-nav-active-fg)]">
                      <TrendingUpIcon aria-hidden="true" className="size-3.5" />
                      {t("workout.progression", {
                        amount: formatLoad(
                          item.progression.toG - item.progression.fromG,
                          unit,
                          locale,
                        ),
                      })}
                    </span>
                    <span className="text-sen-fg-muted">
                      {t("workout.progressionWhy", { reps: item.progression.reps })}
                    </span>
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label={t("workout.removeExercise", { name })}
                className="flex size-10 shrink-0 items-center justify-center rounded-sen-full text-sen-fg-muted hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring"
                onClick={() => {
                  removeExercise.mutate(item.id);
                }}
              >
                <XIcon aria-hidden="true" className="size-5" />
              </button>
            </div>
            <ol className="flex flex-col gap-1">
              {item.sets.map((set) => {
                const number = numbers.get(set.id) ?? 0;
                return (
                  <SetRow
                    key={set.id}
                    set={set}
                    number={number}
                    unit={unit}
                    record={records.has(set)}
                    onStep={(field, direction) => {
                      stepSet.mutate({ setId: set.id, field, direction });
                    }}
                    onToggleDone={() => {
                      toggleDone.mutate(set);
                    }}
                    onEdit={() => {
                      setEditing({ set, number });
                    }}
                  />
                );
              })}
            </ol>
            <Button
              variant="secondary"
              className="self-start"
              onClick={() => {
                addSetTo.mutate(item.id);
              }}
            >
              <PlusIcon aria-hidden="true" className="size-4" />
              {t("workout.addSet")}
            </Button>
          </article>
        );
      })}

      <Button
        variant="secondary"
        onClick={() => {
          setPicking(true);
        }}
      >
        <PlusIcon aria-hidden="true" className="size-4" />
        {t("workout.addExercise")}
      </Button>

      {confirm ? (
        <div className={`flex flex-col gap-3 p-4 ${CARD}`}>
          <p>
            {confirm === "discard"
              ? t("workout.discardConfirm")
              : undone === sets.length
                ? t("workout.finishNothing")
                : t("workout.finishConfirm", { count: undone })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                if (confirm === "discard") leaveAfter(discard.mutateAsync(undefined));
                else finishAndShow();
              }}
            >
              {confirm === "finish" ? t("workout.finish") : t("workout.discard")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setConfirm(null);
              }}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              if (undone > 0) setConfirm("finish");
              else finishAndShow();
            }}
          >
            {t("workout.finish")}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setConfirm("discard");
            }}
          >
            {t("workout.discard")}
          </Button>
        </div>
      )}

      <RestTimerBar detail={detail} />

      <ExercisePicker
        isOpen={picking}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(exercise) => {
          setPicking(false);
          addExercise.mutate(exercise.id);
        }}
      />
      <SetDialog
        set={editing?.set ?? null}
        number={editing?.number ?? 0}
        unit={unit}
        onClose={() => {
          setEditing(null);
        }}
      />
    </div>
  );
}
