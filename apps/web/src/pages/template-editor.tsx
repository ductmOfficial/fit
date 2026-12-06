import {
  DEFAULT_REST_S,
  DEFAULT_TARGET_SETS,
  createTemplate,
  deleteTemplate,
  updateTemplate,
  type Exercise,
  type Template,
} from "@fit/db";
import { Button, Select, SelectItem, TextField } from "@ductmofficial/sen-ui";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import { useState, type SubmitEvent } from "react";

import { PageTitle } from "../components/fitness";
import { ExercisePicker } from "../components/exercise-picker";
import { NumberInput, parseWhole } from "../components/number-input";
import { useDbMutation, useTemplate } from "../db/queries";
import type { MessageKey } from "../i18n/messages";
import { useT } from "../i18n/translate";
import { REST_CHOICES, describeSeconds } from "../lib/duration";
import { exerciseName } from "../lib/exercise";
import { usePreferences } from "../lib/preferences";

interface ItemDraft {
  readonly key: string;
  readonly exercise: Exercise;
  readonly targetSets: string;
  readonly repsMin: string;
  readonly repsMax: string;
  readonly restS: number;
}

interface Draft {
  readonly name: string;
  readonly notes: string;
  readonly items: readonly ItemDraft[];
}

type ItemErrors = Partial<Record<"targetSets" | "repsMin" | "repsMax", MessageKey>>;

function toDraft(template: Template | null): Draft {
  return {
    name: template?.name ?? "",
    notes: template?.notes ?? "",
    items: (template?.items ?? []).map((item) => ({
      key: item.id,
      exercise: item.exercise,
      targetSets: String(item.targetSets),
      repsMin: item.repsMin === null ? "" : String(item.repsMin),
      repsMax: item.repsMax === null ? "" : String(item.repsMax),
      restS: item.restS,
    })),
  };
}

function itemErrors(item: ItemDraft): ItemErrors {
  const errors: ItemErrors = {};
  const sets = parseWhole(item.targetSets);
  if (sets === null || sets < 1 || sets > 20) errors.targetSets = "template.invalidSets";
  const min = parseWhole(item.repsMin);
  const max = parseWhole(item.repsMax);
  if (min !== null && min > 999) errors.repsMin = "template.invalidReps";
  if (max !== null && max > 999) errors.repsMax = "template.invalidReps";
  if (min !== null && max !== null && min > max) errors.repsMax = "template.invalidRange";
  return errors;
}

export function NewTemplatePage() {
  return <TemplateForm template={null} />;
}

const templateRoute = getRouteApi("/templates/$templateId");

export function EditTemplatePage() {
  const t = useT();
  const { templateId } = templateRoute.useParams();
  const template = useTemplate(templateId);
  if (template.isPending) return <p role="status">{t("library.loading")}</p>;
  if (template.isError || template.data === null) {
    return (
      <section className="flex flex-col gap-3">
        <PageTitle title={t("template.editTitle")} />
        <p role="alert">{t("template.notFound")}</p>
        <Link to="/today" className="text-sen-accent-text underline">
          {t("notFound.back")}
        </Link>
      </section>
    );
  }
  return <TemplateForm key={template.data.id} template={template.data} />;
}

function TemplateForm({ template }: { readonly template: Template | null }) {
  const t = useT();
  const { locale } = usePreferences();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(() => toDraft(template));
  const [nameError, setNameError] = useState<MessageKey | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [picking, setPicking] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const goHome = () => void navigate({ to: "/today" });
  const save = useDbMutation(async (db, value: Draft) => {
    const input = {
      name: value.name,
      notes: value.notes,
      items: value.items.map((item) => ({
        exerciseId: item.exercise.id,
        targetSets: parseWhole(item.targetSets) ?? DEFAULT_TARGET_SETS,
        repsMin: parseWhole(item.repsMin),
        repsMax: parseWhole(item.repsMax),
        restS: item.restS,
      })),
    };
    if (template) await updateTemplate(db, template.id, input);
    else await createTemplate(db, input);
  });
  const remove = useDbMutation(async (db, id: string) => {
    await deleteTemplate(db, id);
  });

  const setItem = (key: string, patch: Partial<ItemDraft>) => {
    setDraft((d) => ({
      ...d,
      items: d.items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    }));
  };
  const move = (index: number, by: -1 | 1) => {
    setDraft((d) => {
      const items = [...d.items];
      const [item] = items.splice(index, 1);
      if (item) items.splice(index + by, 0, item);
      return { ...d, items };
    });
  };

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = draft.name.trim();
    const error: MessageKey | null =
      name === "" ? "exercise.nameRequired" : name.length > 80 ? "exercise.nameTooLong" : null;
    setNameError(error);
    setShowErrors(true);
    const invalid = draft.items.some((item) => Object.keys(itemErrors(item)).length > 0);
    if (error || invalid) return;
    save.mutate({ ...draft, name }, { onSuccess: goHome });
  };

  const title = template ? t("template.editTitle") : t("template.newTitle");
  return (
    <section aria-labelledby="template-title" className="flex flex-col gap-4">
      <PageTitle id="template-title" eyebrow={t("templates.title")} title={title} />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          label={t("template.name")}
          value={draft.name}
          error={nameError && t(nameError)}
          autoComplete="off"
          onChange={(event) => {
            setDraft({ ...draft, name: event.target.value });
          }}
        />
        <TextField
          label={t("template.notes")}
          value={draft.notes}
          autoComplete="off"
          onChange={(event) => {
            setDraft({ ...draft, notes: event.target.value });
          }}
        />

        <h2 className="text-lg font-semibold">{t("template.exercises")}</h2>
        {draft.items.length === 0 && (
          <p className="text-sen-fg-muted">{t("template.noExercises")}</p>
        )}
        <ol className="flex flex-col gap-3">
          {draft.items.map((item, index) => {
            const name = exerciseName(item.exercise, locale);
            const errors = showErrors ? itemErrors(item) : {};
            return (
              <li
                key={item.key}
                aria-label={name}
                className="flex flex-col gap-3 rounded-sen-lg border border-sen-border-subtle p-3"
              >
                <div className="flex items-center gap-1">
                  <span className="flex-1 font-medium">{name}</span>
                  <IconButton
                    label={t("template.moveUp", { name })}
                    disabled={index === 0}
                    onClick={() => {
                      move(index, -1);
                    }}
                  >
                    <ArrowUpIcon aria-hidden="true" className="size-5" />
                  </IconButton>
                  <IconButton
                    label={t("template.moveDown", { name })}
                    disabled={index === draft.items.length - 1}
                    onClick={() => {
                      move(index, 1);
                    }}
                  >
                    <ArrowDownIcon aria-hidden="true" className="size-5" />
                  </IconButton>
                  <IconButton
                    label={t("template.remove", { name })}
                    onClick={() => {
                      setDraft((d) => ({ ...d, items: d.items.filter((i) => i.key !== item.key) }));
                    }}
                  >
                    <XIcon aria-hidden="true" className="size-5" />
                  </IconButton>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <NumberInput
                    label={t("template.sets")}
                    value={item.targetSets}
                    error={errors.targetSets && t(errors.targetSets)}
                    onChange={(value) => {
                      setItem(item.key, { targetSets: value });
                    }}
                  />
                  <NumberInput
                    label={t("template.repsMin")}
                    value={item.repsMin}
                    error={errors.repsMin && t(errors.repsMin)}
                    onChange={(value) => {
                      setItem(item.key, { repsMin: value });
                    }}
                  />
                  <NumberInput
                    label={t("template.repsMax")}
                    value={item.repsMax}
                    error={errors.repsMax && t(errors.repsMax)}
                    onChange={(value) => {
                      setItem(item.key, { repsMax: value });
                    }}
                  />
                </div>
                <Select
                  label={t("template.rest")}
                  value={String(item.restS)}
                  onChange={(key) => {
                    setItem(item.key, { restS: Number(key) });
                  }}
                >
                  {REST_CHOICES.map((seconds) => (
                    <SelectItem key={seconds} id={String(seconds)}>
                      {t(...describeSeconds(seconds))}
                    </SelectItem>
                  ))}
                </Select>
              </li>
            );
          })}
        </ol>
        <Button
          variant="secondary"
          onClick={() => {
            setPicking(true);
          }}
        >
          <PlusIcon aria-hidden="true" className="size-4" />
          {t("template.addExercise")}
        </Button>

        {save.isError && (
          <p role="alert" className="text-sen-danger">
            {t("common.saveFailed")}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={goHome}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {t("common.save")}
          </Button>
        </div>
      </form>

      {template &&
        (confirmingDelete ? (
          <div className="flex flex-col gap-3 rounded-sen-md border border-sen-border-subtle p-3">
            <p>{t("template.deleteConfirm", { name: template.name })}</p>
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  // The form unmounts once the template is gone; navigate after the write rather
                  // than in a `mutate` callback, which React Query skips after unmounting.
                  remove.mutateAsync(template.id).then(goHome, () => undefined);
                }}
              >
                {t("template.delete")}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setConfirmingDelete(false);
                }}
              >
                {t("common.cancel")}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => {
              setConfirmingDelete(true);
            }}
          >
            {t("template.delete")}
          </Button>
        ))}

      <ExercisePicker
        isOpen={picking}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(exercise) => {
          setPicking(false);
          setDraft((d) => ({
            ...d,
            items: [
              ...d.items,
              {
                key: crypto.randomUUID(),
                exercise,
                targetSets: String(DEFAULT_TARGET_SETS),
                repsMin: "",
                repsMax: "",
                restS: DEFAULT_REST_S,
              },
            ],
          }));
        }}
      />
    </section>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  readonly label: string;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-sen-full text-sen-fg-muted hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring disabled:opacity-40"
    >
      {children}
    </button>
  );
}
