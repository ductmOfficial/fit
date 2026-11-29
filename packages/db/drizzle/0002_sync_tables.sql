CREATE TABLE "sync_clock" (
	"aggregate_type" text NOT NULL,
	"aggregate_id" text NOT NULL,
	"hlc" text NOT NULL,
	CONSTRAINT "sync_clock_aggregate_type_aggregate_id_pk" PRIMARY KEY("aggregate_type","aggregate_id")
);
--> statement-breakpoint
CREATE TABLE "sync_outbox" (
	"aggregate_type" text NOT NULL,
	"aggregate_id" text NOT NULL,
	"seq" bigint NOT NULL,
	CONSTRAINT "sync_outbox_aggregate_type_aggregate_id_pk" PRIMARY KEY("aggregate_type","aggregate_id")
);
--> statement-breakpoint
CREATE TABLE "sync_state" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
