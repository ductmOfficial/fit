import { displayMass, recordsBeaten, type MassUnit, type Records } from "@fit/core";
import type { SetEntry } from "@fit/db";
import { CheckIcon, MinusIcon, PlusIcon, TrophyIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useT } from "../i18n/translate";
import { formatLoad, formatNumber } from "../lib/format";
import { usePreferences } from "../lib/preferences";

export interface SetRowProps {
  readonly set: SetEntry;
  /** 1-based number among sets of the same kind. */
  readonly number: number;
  readonly unit: MassUnit;
  /** Records from earlier sessions; a done set that beats one shows a trophy. */
  readonly recordsBefore: Records;
  readonly onStep: (field: "weightG" | "reps", direction: 1 | -1) => void;
  readonly onToggleDone: () => void;
  readonly onEdit: () => void;
}

/**
 * One set: load and reps with − and + buttons, and a done button. A set prefilled with last
 * session's numbers is logged with a single tap on done; tapping a number opens the full editor.
 */
export function SetRow({
  set,
  number,
  unit,
  recordsBefore,
  onStep,
  onToggleDone,
  onEdit,
}: SetRowProps) {
  const t = useT();
  const { locale } = usePreferences();
  const done = set.doneAt !== null;
  const warmup = set.kind === "warmup";
  const load = formatLoad(set.weightG, unit, locale);
  const record = done && recordsBeaten(set, recordsBefore).length > 0;
  return (
    <li
      aria-label={warmup ? t("set.warmupLabel", { number }) : t("set.label", { number })}
      className={`grid grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-1 sm:gap-1.5 rounded-sen-md px-1 py-1 ${
        done ? "bg-[var(--fit-nav-active-bg)]" : ""
      }`}
    >
      {record ? (
        <TrophyIcon
          role="img"
          aria-label={t("set.record")}
          className="mx-auto size-5 text-sen-accent-text"
        />
      ) : (
        <span
          aria-hidden="true"
          className="text-center text-sen-sm font-semibold text-sen-fg-muted"
        >
          {warmup ? t("set.warmupShort") : number}
        </span>
      )}
      <Stepper
        less={t("set.lessLoad", { number })}
        more={t("set.moreLoad", { number })}
        valueLabel={t("set.editLoad", { load, number })}
        onStep={(direction) => {
          onStep("weightG", direction);
        }}
        onEdit={onEdit}
      >
        <span className="block font-display text-base leading-tight font-semibold tabular-nums sm:text-lg">
          {formatNumber(displayMass(set.weightG, unit), locale)}
        </span>
        <span className="block text-[0.6875rem] leading-none text-sen-fg-muted">{unit}</span>
      </Stepper>
      <Stepper
        less={t("set.fewerReps", { number })}
        more={t("set.moreReps", { number })}
        valueLabel={t("set.editReps", { reps: set.reps, number })}
        onStep={(direction) => {
          onStep("reps", direction);
        }}
        onEdit={onEdit}
      >
        <span className="block font-display text-base leading-tight font-semibold tabular-nums sm:text-lg">
          {set.reps}
        </span>
        <span className="block text-[0.6875rem] leading-none text-sen-fg-muted">
          {t("set.reps")}
        </span>
      </Stepper>
      <button
        type="button"
        aria-label={t("set.done", { number })}
        aria-pressed={done}
        onClick={onToggleDone}
        className={`flex size-11 items-center justify-center rounded-sen-full border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sen-focus-ring ${
          done
            ? "border-sen-accent bg-sen-accent text-sen-on-accent"
            : "border-sen-border text-sen-fg-muted hover:bg-sen-surface-hover"
        }`}
      >
        <CheckIcon aria-hidden="true" className="size-6" />
      </button>
    </li>
  );
}

function Stepper({
  less,
  more,
  valueLabel,
  onStep,
  onEdit,
  children,
}: {
  readonly less: string;
  readonly more: string;
  readonly valueLabel: string;
  readonly onStep: (direction: 1 | -1) => void;
  readonly onEdit: () => void;
  readonly children: ReactNode;
}) {
  const button =
    "flex size-10 shrink-0 items-center justify-center rounded-sen-full text-sen-fg-muted hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring";
  return (
    <div className="flex items-center justify-between">
      <button
        type="button"
        aria-label={less}
        className={button}
        onClick={() => {
          onStep(-1);
        }}
      >
        <MinusIcon aria-hidden="true" className="size-4" />
      </button>
      <button
        type="button"
        aria-label={valueLabel}
        onClick={onEdit}
        className="min-h-10 min-w-0 flex-1 truncate rounded-sen-sm text-center font-medium hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring"
      >
        {children}
      </button>
      <button
        type="button"
        aria-label={more}
        className={button}
        onClick={() => {
          onStep(1);
        }}
      >
        <PlusIcon aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
