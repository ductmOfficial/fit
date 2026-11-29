-- Change capture for sync (ADR 0004). Every write to a synced table records the aggregate it
-- belongs to in sync_outbox, unless the write is a change applied from another device
-- (SET LOCAL fit.applying = 'on'). `seq` moves on every write, so a push only acknowledges
-- the versions it actually sent.
CREATE SEQUENCE "sync_outbox_seq";
--> statement-breakpoint
CREATE FUNCTION "fit_capture"() RETURNS trigger LANGUAGE plpgsql AS $$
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
CREATE TRIGGER "exercise_capture" AFTER INSERT OR UPDATE OR DELETE ON "exercise" FOR EACH ROW EXECUTE FUNCTION fit_capture();
--> statement-breakpoint
CREATE TRIGGER "workout_template_capture" AFTER INSERT OR UPDATE OR DELETE ON "workout_template" FOR EACH ROW EXECUTE FUNCTION fit_capture();
--> statement-breakpoint
CREATE TRIGGER "template_exercise_capture" AFTER INSERT OR UPDATE OR DELETE ON "template_exercise" FOR EACH ROW EXECUTE FUNCTION fit_capture();
--> statement-breakpoint
CREATE TRIGGER "workout_capture" AFTER INSERT OR UPDATE OR DELETE ON "workout" FOR EACH ROW EXECUTE FUNCTION fit_capture();
--> statement-breakpoint
CREATE TRIGGER "workout_exercise_capture" AFTER INSERT OR UPDATE OR DELETE ON "workout_exercise" FOR EACH ROW EXECUTE FUNCTION fit_capture();
--> statement-breakpoint
CREATE TRIGGER "set_entry_capture" AFTER INSERT OR UPDATE OR DELETE ON "set_entry" FOR EACH ROW EXECUTE FUNCTION fit_capture();
--> statement-breakpoint
CREATE TRIGGER "body_metric_capture" AFTER INSERT OR UPDATE OR DELETE ON "body_metric" FOR EACH ROW EXECUTE FUNCTION fit_capture();
--> statement-breakpoint
CREATE TRIGGER "setting_capture" AFTER INSERT OR UPDATE OR DELETE ON "setting" FOR EACH ROW EXECUTE FUNCTION fit_capture();
