-- Change capture for the body metric tables (ADR 0004): a scan travels with its regions, and each
-- blood pressure reading is an aggregate of its own.
CREATE OR REPLACE FUNCTION "fit_capture"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  rec record;
  agg_type text;
  agg_id text;
BEGIN
  IF current_setting('fit.applying', true) = 'on' THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'DELETE' THEN
    rec := OLD;
  ELSE
    rec := NEW;
  END IF;
  CASE TG_TABLE_NAME
    WHEN 'exercise' THEN
      agg_type := 'exercise';
      agg_id := rec.id;
    WHEN 'workout_template' THEN
      agg_type := 'template';
      agg_id := rec.id;
    WHEN 'template_exercise' THEN
      agg_type := 'template';
      agg_id := rec.template_id;
    WHEN 'workout' THEN
      agg_type := 'workout';
      agg_id := rec.id;
    WHEN 'workout_exercise' THEN
      agg_type := 'workout';
      agg_id := rec.workout_id;
    WHEN 'set_entry' THEN
      -- On a cascade from a deleted workout exercise the parent is already gone; the parent's own
      -- trigger has recorded the workout.
      agg_type := 'workout';
      SELECT workout_id INTO agg_id FROM workout_exercise WHERE id = rec.workout_exercise_id;
    WHEN 'body_metric' THEN
      agg_type := 'body';
      agg_id := rec.id;
    WHEN 'setting' THEN
      agg_type := 'setting';
      agg_id := rec.key;
    WHEN 'body_scan' THEN
      agg_type := 'scan';
      agg_id := rec.id;
    WHEN 'body_scan_segment' THEN
      agg_type := 'scan';
      agg_id := rec.scan_id;
    WHEN 'blood_pressure' THEN
      agg_type := 'bp';
      agg_id := rec.id;
  END CASE;
  IF agg_id IS NOT NULL THEN
    INSERT INTO sync_outbox (aggregate_type, aggregate_id, seq)
    VALUES (agg_type, agg_id, nextval('sync_outbox_seq'))
    ON CONFLICT (aggregate_type, aggregate_id) DO UPDATE SET seq = EXCLUDED.seq;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "body_scan_capture" AFTER INSERT OR UPDATE OR DELETE ON "body_scan" FOR EACH ROW EXECUTE FUNCTION fit_capture();
--> statement-breakpoint
CREATE TRIGGER "body_scan_segment_capture" AFTER INSERT OR UPDATE OR DELETE ON "body_scan_segment" FOR EACH ROW EXECUTE FUNCTION fit_capture();
--> statement-breakpoint
CREATE TRIGGER "blood_pressure_capture" AFTER INSERT OR UPDATE OR DELETE ON "blood_pressure" FOR EACH ROW EXECUTE FUNCTION fit_capture();
