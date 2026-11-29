import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Measurements are integers in the smallest unit (ADR 0001): grams, metres, seconds, millimetres.
// Aggregate roots carry `updated_at` and a `deleted_at` tombstone so they can sync later (ADR 0003);
// child rows travel with their root and are replaced with it.

export const EXERCISE_KINDS = ["strength", "cardio"] as const;
export const EQUIPMENT = [
  "barbell",
  "dumbbell",
  "kettlebell",
  "machine",
  "cable",
  "bodyweight",
  "other",
] as const;
export const MUSCLE_GROUPS = [
  "chest",
  "back",
  "shoulders",
  "biceps",
  "triceps",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
  "core",
  "full_body",
  "cardio",
] as const;
export const SET_KINDS = ["warmup", "working"] as const;
export const BODY_METRIC_KINDS = ["weight"] as const;

export type ExerciseKind = (typeof EXERCISE_KINDS)[number];
export type Equipment = (typeof EQUIPMENT)[number];
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];
export type BodyMetricKind = (typeof BODY_METRIC_KINDS)[number];

export const exerciseKind = pgEnum("exercise_kind", EXERCISE_KINDS);
export const equipment = pgEnum("equipment", EQUIPMENT);
export const muscleGroup = pgEnum("muscle_group", MUSCLE_GROUPS);
export const setKind = pgEnum("set_kind", SET_KINDS);
export const bodyMetricKind = pgEnum("body_metric_kind", BODY_METRIC_KINDS);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
};

export const exercise = pgTable(
  "exercise",
  {
    id: text("id").primaryKey(),
    builtinKey: text("builtin_key"),
    name: text("name").notNull(),
    kind: exerciseKind("kind").notNull().default("strength"),
    equipment: equipment("equipment").notNull(),
    muscleGroup: muscleGroup("muscle_group").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("exercise_builtin_key_idx").on(t.builtinKey),
    check("exercise_name_length", sql`char_length(${t.name}) between 1 and 80`),
  ],
);

export const workoutTemplate = pgTable(
  "workout_template",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    notes: text("notes"),
    position: integer("position").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [check("workout_template_name_length", sql`char_length(${t.name}) between 1 and 80`)],
);

export const templateExercise = pgTable(
  "template_exercise",
  {
    id: text("id").primaryKey(),
    templateId: text("template_id")
      .notNull()
      .references(() => workoutTemplate.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id")
      .notNull()
      .references(() => exercise.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
    targetSets: smallint("target_sets").notNull().default(3),
    repsMin: smallint("reps_min"),
    repsMax: smallint("reps_max"),
    restS: integer("rest_s").notNull().default(120),
  },
  (t) => [
    index("template_exercise_template_idx").on(t.templateId),
    check("template_exercise_target_sets", sql`${t.targetSets} between 1 and 20`),
    check(
      "template_exercise_reps",
      sql`${t.repsMin} is null or ${t.repsMax} is null or (${t.repsMin} >= 0 and ${t.repsMin} <= ${t.repsMax})`,
    ),
    check("template_exercise_rest", sql`${t.restS} between 0 and 3600`),
  ],
);

export const workout = pgTable(
  "workout",
  {
    id: text("id").primaryKey(),
    templateId: text("template_id").references(() => workoutTemplate.id, {
      onDelete: "set null",
    }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [
    index("workout_started_at_idx").on(t.startedAt),
    check("workout_ended_after_start", sql`${t.endedAt} is null or ${t.endedAt} >= ${t.startedAt}`),
  ],
);

export const workoutExercise = pgTable(
  "workout_exercise",
  {
    id: text("id").primaryKey(),
    workoutId: text("workout_id")
      .notNull()
      .references(() => workout.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id")
      .notNull()
      .references(() => exercise.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
    // Rest after each set, copied from the template so the timer works without it.
    restS: integer("rest_s").notNull().default(120),
  },
  (t) => [
    index("workout_exercise_workout_idx").on(t.workoutId),
    check("workout_exercise_rest", sql`${t.restS} between 0 and 3600`),
    index("workout_exercise_exercise_idx").on(t.exerciseId),
  ],
);

export const setEntry = pgTable(
  "set_entry",
  {
    id: text("id").primaryKey(),
    workoutExerciseId: text("workout_exercise_id")
      .notNull()
      .references(() => workoutExercise.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    kind: setKind("kind").notNull().default("working"),
    weightG: integer("weight_g").notNull().default(0),
    reps: smallint("reps").notNull().default(0),
    rpeX10: smallint("rpe_x10"),
    durationS: integer("duration_s"),
    distanceM: integer("distance_m"),
    doneAt: timestamp("done_at", { withTimezone: true }),
  },
  (t) => [
    index("set_entry_workout_exercise_idx").on(t.workoutExerciseId),
    check("set_entry_weight", sql`${t.weightG} >= 0`),
    check("set_entry_reps", sql`${t.reps} >= 0`),
    check(
      "set_entry_rpe",
      sql`${t.rpeX10} is null or (${t.rpeX10} between 10 and 100 and ${t.rpeX10} % 5 = 0)`,
    ),
    check("set_entry_duration", sql`${t.durationS} is null or ${t.durationS} >= 0`),
    check("set_entry_distance", sql`${t.distanceM} is null or ${t.distanceM} >= 0`),
  ],
);

export const bodyMetric = pgTable(
  "body_metric",
  {
    // `<kind>:<date>`, so the same day is the same row on every device (ADR 0003).
    id: text("id").primaryKey(),
    measuredOn: date("measured_on").notNull(),
    kind: bodyMetricKind("kind").notNull(),
    value: integer("value").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("body_metric_day_kind_idx").on(t.measuredOn, t.kind),
    check("body_metric_value", sql`${t.value} > 0`),
  ],
);

export const setting = pgTable("setting", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// Sync bookkeeping, local to each device (ADR 0004). Not part of backups.

/** Aggregates changed on this device and not yet pushed; `seq` moves on every change. */
export const syncOutbox = pgTable(
  "sync_outbox",
  {
    aggregateType: text("aggregate_type").notNull(),
    aggregateId: text("aggregate_id").notNull(),
    seq: bigint("seq", { mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.aggregateType, t.aggregateId] })],
);

/** The clock of the version of each aggregate this device holds. */
export const syncClock = pgTable(
  "sync_clock",
  {
    aggregateType: text("aggregate_type").notNull(),
    aggregateId: text("aggregate_id").notNull(),
    hlc: text("hlc").notNull(),
  },
  (t) => [primaryKey({ columns: [t.aggregateType, t.aggregateId] })],
);

/** Device id, last clock, server cursor and keys for this device. */
export const syncState = pgTable("sync_state", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export type Exercise = typeof exercise.$inferSelect;
export type Workout = typeof workout.$inferSelect;
export type SetEntry = typeof setEntry.$inferSelect;
export type NewExercise = typeof exercise.$inferInsert;
