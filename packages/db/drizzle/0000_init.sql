CREATE TYPE "public"."body_metric_kind" AS ENUM('weight');--> statement-breakpoint
CREATE TYPE "public"."equipment" AS ENUM('barbell', 'dumbbell', 'kettlebell', 'machine', 'cable', 'bodyweight', 'other');--> statement-breakpoint
CREATE TYPE "public"."exercise_kind" AS ENUM('strength', 'cardio');--> statement-breakpoint
CREATE TYPE "public"."muscle_group" AS ENUM('chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core', 'full_body', 'cardio');--> statement-breakpoint
CREATE TYPE "public"."set_kind" AS ENUM('warmup', 'working');--> statement-breakpoint
CREATE TABLE "body_metric" (
	"id" text PRIMARY KEY NOT NULL,
	"measured_on" date NOT NULL,
	"kind" "body_metric_kind" NOT NULL,
	"value" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "body_metric_value" CHECK ("body_metric"."value" > 0)
);
--> statement-breakpoint
CREATE TABLE "exercise" (
	"id" text PRIMARY KEY NOT NULL,
	"builtin_key" text,
	"name" text NOT NULL,
	"kind" "exercise_kind" DEFAULT 'strength' NOT NULL,
	"equipment" "equipment" NOT NULL,
	"muscle_group" "muscle_group" NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "exercise_name_length" CHECK (char_length("exercise"."name") between 1 and 80)
);
--> statement-breakpoint
CREATE TABLE "set_entry" (
	"id" text PRIMARY KEY NOT NULL,
	"workout_exercise_id" text NOT NULL,
	"position" integer NOT NULL,
	"kind" "set_kind" DEFAULT 'working' NOT NULL,
	"weight_g" integer DEFAULT 0 NOT NULL,
	"reps" smallint DEFAULT 0 NOT NULL,
	"rpe_x10" smallint,
	"duration_s" integer,
	"distance_m" integer,
	"done_at" timestamp with time zone,
	CONSTRAINT "set_entry_weight" CHECK ("set_entry"."weight_g" >= 0),
	CONSTRAINT "set_entry_reps" CHECK ("set_entry"."reps" >= 0),
	CONSTRAINT "set_entry_rpe" CHECK ("set_entry"."rpe_x10" is null or ("set_entry"."rpe_x10" between 10 and 100 and "set_entry"."rpe_x10" % 5 = 0)),
	CONSTRAINT "set_entry_duration" CHECK ("set_entry"."duration_s" is null or "set_entry"."duration_s" >= 0),
	CONSTRAINT "set_entry_distance" CHECK ("set_entry"."distance_m" is null or "set_entry"."distance_m" >= 0)
);
--> statement-breakpoint
CREATE TABLE "setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "template_exercise" (
	"id" text PRIMARY KEY NOT NULL,
	"template_id" text NOT NULL,
	"exercise_id" text NOT NULL,
	"position" integer NOT NULL,
	"target_sets" smallint DEFAULT 3 NOT NULL,
	"reps_min" smallint,
	"reps_max" smallint,
	"rest_s" integer DEFAULT 120 NOT NULL,
	CONSTRAINT "template_exercise_target_sets" CHECK ("template_exercise"."target_sets" between 1 and 20),
	CONSTRAINT "template_exercise_reps" CHECK ("template_exercise"."reps_min" is null or "template_exercise"."reps_max" is null or ("template_exercise"."reps_min" >= 0 and "template_exercise"."reps_min" <= "template_exercise"."reps_max")),
	CONSTRAINT "template_exercise_rest" CHECK ("template_exercise"."rest_s" between 0 and 3600)
);
--> statement-breakpoint
CREATE TABLE "workout" (
	"id" text PRIMARY KEY NOT NULL,
	"template_id" text,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "workout_ended_after_start" CHECK ("workout"."ended_at" is null or "workout"."ended_at" >= "workout"."started_at")
);
--> statement-breakpoint
CREATE TABLE "workout_exercise" (
	"id" text PRIMARY KEY NOT NULL,
	"workout_id" text NOT NULL,
	"exercise_id" text NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workout_template" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"notes" text,
	"position" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "workout_template_name_length" CHECK (char_length("workout_template"."name") between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "set_entry" ADD CONSTRAINT "set_entry_workout_exercise_id_workout_exercise_id_fk" FOREIGN KEY ("workout_exercise_id") REFERENCES "public"."workout_exercise"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_exercise" ADD CONSTRAINT "template_exercise_template_id_workout_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."workout_template"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_exercise" ADD CONSTRAINT "template_exercise_exercise_id_exercise_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercise"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout" ADD CONSTRAINT "workout_template_id_workout_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."workout_template"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_exercise" ADD CONSTRAINT "workout_exercise_workout_id_workout_id_fk" FOREIGN KEY ("workout_id") REFERENCES "public"."workout"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_exercise" ADD CONSTRAINT "workout_exercise_exercise_id_exercise_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercise"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "body_metric_day_kind_idx" ON "body_metric" USING btree ("measured_on","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "exercise_builtin_key_idx" ON "exercise" USING btree ("builtin_key");--> statement-breakpoint
CREATE INDEX "set_entry_workout_exercise_idx" ON "set_entry" USING btree ("workout_exercise_id");--> statement-breakpoint
CREATE INDEX "template_exercise_template_idx" ON "template_exercise" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "workout_started_at_idx" ON "workout" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "workout_exercise_workout_idx" ON "workout_exercise" USING btree ("workout_id");--> statement-breakpoint
CREATE INDEX "workout_exercise_exercise_idx" ON "workout_exercise" USING btree ("exercise_id");