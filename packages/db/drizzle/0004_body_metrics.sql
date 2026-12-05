CREATE TYPE "public"."arm" AS ENUM('left', 'right');--> statement-breakpoint
CREATE TYPE "public"."body_region" AS ENUM('left_arm', 'right_arm', 'trunk', 'left_leg', 'right_leg');--> statement-breakpoint
CREATE TYPE "public"."bp_location" AS ENUM('home', 'station', 'clinic', 'other');--> statement-breakpoint
ALTER TYPE "public"."body_metric_kind" ADD VALUE 'chest';--> statement-breakpoint
ALTER TYPE "public"."body_metric_kind" ADD VALUE 'waist';--> statement-breakpoint
ALTER TYPE "public"."body_metric_kind" ADD VALUE 'hip';--> statement-breakpoint
ALTER TYPE "public"."body_metric_kind" ADD VALUE 'shoulder_circumference';--> statement-breakpoint
ALTER TYPE "public"."body_metric_kind" ADD VALUE 'shoulder_width';--> statement-breakpoint
CREATE TABLE "blood_pressure" (
	"id" text PRIMARY KEY NOT NULL,
	"measured_at" timestamp with time zone NOT NULL,
	"systolic" smallint NOT NULL,
	"diastolic" smallint NOT NULL,
	"pulse" smallint,
	"location" "bp_location" DEFAULT 'home' NOT NULL,
	"device" text,
	"minutes_since_caffeine" integer,
	"arm" "arm",
	"scan_id" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "blood_pressure_systolic" CHECK ("blood_pressure"."systolic" between 60 and 260),
	CONSTRAINT "blood_pressure_diastolic" CHECK ("blood_pressure"."diastolic" between 30 and 160 and "blood_pressure"."diastolic" < "blood_pressure"."systolic"),
	CONSTRAINT "blood_pressure_pulse" CHECK ("blood_pressure"."pulse" is null or "blood_pressure"."pulse" between 25 and 250),
	CONSTRAINT "blood_pressure_caffeine" CHECK ("blood_pressure"."minutes_since_caffeine" is null or "blood_pressure"."minutes_since_caffeine" >= 0)
);
--> statement-breakpoint
CREATE TABLE "body_scan" (
	"id" text PRIMARY KEY NOT NULL,
	"measured_at" timestamp with time zone NOT NULL,
	"device" text,
	"device_version" text,
	"location" text,
	"fasted" boolean,
	"minutes_since_caffeine" integer,
	"note" text,
	"weight_g" integer NOT NULL,
	"height_mm" integer,
	"body_score" smallint,
	"body_type" text,
	"smm_g" integer,
	"fat_mass_g" integer,
	"pbf_x10" smallint,
	"lean_mass_g" integer,
	"protein_g" integer,
	"protein_pct_x10" smallint,
	"mineral_g" integer,
	"water_ml" integer,
	"water_pct_x10" smallint,
	"muscle_pct_x10" smallint,
	"smi_x10" smallint,
	"visceral_level" smallint,
	"whr_x100" smallint,
	"bmi_x10" smallint,
	"obesity_pct" smallint,
	"bmr_kcal" integer,
	"maintenance_kcal" integer,
	"target_weight_g" integer,
	"adjust_weight_g" integer,
	"adjust_muscle_g" integer,
	"adjust_fat_g" integer,
	"ranges" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "body_scan_weight" CHECK ("body_scan"."weight_g" > 0),
	CONSTRAINT "body_scan_caffeine" CHECK ("body_scan"."minutes_since_caffeine" is null or "body_scan"."minutes_since_caffeine" >= 0)
);
--> statement-breakpoint
CREATE TABLE "body_scan_segment" (
	"id" text PRIMARY KEY NOT NULL,
	"scan_id" text NOT NULL,
	"region" "body_region" NOT NULL,
	"lean_g" integer,
	"fat_g" integer,
	"lean_imbalance_x10" smallint,
	"fat_verified" boolean DEFAULT true NOT NULL,
	CONSTRAINT "body_scan_segment_mass" CHECK (("body_scan_segment"."lean_g" is null or "body_scan_segment"."lean_g" >= 0) and ("body_scan_segment"."fat_g" is null or "body_scan_segment"."fat_g" >= 0))
);
--> statement-breakpoint
ALTER TABLE "body_metric" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "blood_pressure" ADD CONSTRAINT "blood_pressure_scan_id_body_scan_id_fk" FOREIGN KEY ("scan_id") REFERENCES "public"."body_scan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_scan_segment" ADD CONSTRAINT "body_scan_segment_scan_id_body_scan_id_fk" FOREIGN KEY ("scan_id") REFERENCES "public"."body_scan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blood_pressure_measured_at_idx" ON "blood_pressure" USING btree ("measured_at");--> statement-breakpoint
CREATE INDEX "body_scan_measured_at_idx" ON "body_scan" USING btree ("measured_at");--> statement-breakpoint
CREATE UNIQUE INDEX "body_scan_segment_region_idx" ON "body_scan_segment" USING btree ("scan_id","region");