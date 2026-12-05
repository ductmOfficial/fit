import { decodeHlc, encodeHlc, receive, remoteWins, tick, type Change, type Hlc } from "@fit/sync";
import { and, asc, eq, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "./client";
import { rowFromJson, rowToJson } from "./rows";
import {
  bloodPressure,
  bodyMetric,
  bodyScan,
  bodyScanSegment,
  exercise,
  setEntry,
  setting,
  syncClock,
  syncOutbox,
  syncState,
  templateExercise,
  workout,
  workoutExercise,
  workoutTemplate,
} from "./schema";

/** Aggregate types, in the order they can be applied: referenced rows first. */
export const AGGREGATE_TYPES = [
  "setting",
  "exercise",
  "body",
  "scan",
  "bp",
  "template",
  "workout",
] as const;
export type AggregateType = (typeof AGGREGATE_TYPES)[number];

const order = (type: string) => AGGREGATE_TYPES.indexOf(type as AggregateType);

// ---------------------------------------------------------------- device state

/** Values this device keeps for sync; none of them sync. */
export interface SyncStateValues {
  deviceId: string;
  clock: string;
  /** Last server sequence number pulled. */
  lastSeq: number;
  authToken: string;
  /** The data key, as base64. */
  dataKey: string;
  /** Kept so it can be shown again to add a device; as secret as the data key next to it. */
  recoveryCode: string;
  lastSyncedAt: string;
}

export async function getSyncState<K extends keyof SyncStateValues>(
  db: DbOrTx,
  key: K,
): Promise<SyncStateValues[K] | undefined> {
  const [row] = await db.select().from(syncState).where(eq(syncState.key, key));
  return (row?.value as { value: SyncStateValues[K] } | undefined)?.value;
}

export async function setSyncState<K extends keyof SyncStateValues>(
  db: DbOrTx,
  key: K,
  value: SyncStateValues[K],
): Promise<void> {
  // Wrapped in an object: a bare string of digits read back from jsonb would become a number.
  const wrapped = { value };
  await db
    .insert(syncState)
    .values({ key, value: wrapped })
    .onConflictDoUpdate({ target: syncState.key, set: { value: wrapped } });
}

/** Forgets the server, keys and cursor on this device; the data stays. */
export async function clearSyncState(db: DbOrTx): Promise<void> {
  await db.delete(syncState).where(sql`${syncState.key} <> 'deviceId'`);
}

/** This device's id, created on first use. */
export async function deviceId(db: DbOrTx): Promise<string> {
  const existing = await getSyncState(db, "deviceId");
  if (existing) return existing;
  const id = crypto.randomUUID().slice(0, 8);
  await setSyncState(db, "deviceId", id);
  return id;
}

async function lastClock(db: DbOrTx): Promise<Hlc> {
  const stored = await getSyncState(db, "clock");
  return stored ? decodeHlc(stored) : { wallMs: 0, counter: 0, deviceId: await deviceId(db) };
}

// ---------------------------------------------------------------- aggregates

/** An aggregate's rows as JSON, or `null` when its root row does not exist. */
export async function exportAggregate(
  db: DbOrTx,
  type: AggregateType,
  id: string,
): Promise<unknown> {
  switch (type) {
    case "exercise": {
      const [row] = await db.select().from(exercise).where(eq(exercise.id, id));
      return row ? rowToJson(row) : null;
    }
    case "body": {
      const [row] = await db.select().from(bodyMetric).where(eq(bodyMetric.id, id));
      return row ? rowToJson(row) : null;
    }
    case "setting": {
      const [row] = await db.select().from(setting).where(eq(setting.key, id));
      return row ? rowToJson(row) : null;
    }
    case "bp": {
      const [row] = await db.select().from(bloodPressure).where(eq(bloodPressure.id, id));
      return row ? rowToJson(row) : null;
    }
    case "scan": {
      const [row] = await db.select().from(bodyScan).where(eq(bodyScan.id, id));
      if (!row) return null;
      const segments = await db
        .select()
        .from(bodyScanSegment)
        .where(eq(bodyScanSegment.scanId, id))
        .orderBy(asc(bodyScanSegment.region));
      return { scan: rowToJson(row), segments: segments.map(rowToJson) };
    }
    case "template": {
      const [row] = await db.select().from(workoutTemplate).where(eq(workoutTemplate.id, id));
      if (!row) return null;
      const items = await db
        .select()
        .from(templateExercise)
        .where(eq(templateExercise.templateId, id))
        .orderBy(asc(templateExercise.position));
      return { template: rowToJson(row), items: items.map(rowToJson) };
    }
    case "workout": {
      const [row] = await db.select().from(workout).where(eq(workout.id, id));
      if (!row) return null;
      const exercises = await db
        .select()
        .from(workoutExercise)
        .where(eq(workoutExercise.workoutId, id))
        .orderBy(asc(workoutExercise.position));
      const sets = await db
        .select({ set: setEntry })
        .from(setEntry)
        .innerJoin(workoutExercise, eq(workoutExercise.id, setEntry.workoutExerciseId))
        .where(eq(workoutExercise.workoutId, id))
        .orderBy(asc(setEntry.position));
      return {
        workout: rowToJson(row),
        exercises: exercises.map(rowToJson),
        sets: sets.map((s) => rowToJson(s.set)),
      };
    }
  }
}

type Json = Record<string, unknown>;

async function exists(db: DbOrTx, table: typeof workoutTemplate | typeof bodyScan, id: unknown) {
  if (typeof id !== "string") return false;
  const [row] = await db.select({ id: table.id }).from(table).where(eq(table.id, id));
  return row !== undefined;
}

/** Writes an aggregate as received, replacing its rows; `null` deletes it. */
export async function importAggregate(
  db: DbOrTx,
  type: AggregateType,
  id: string,
  payload: unknown,
): Promise<void> {
  const value = rowFromJson;
  switch (type) {
    case "exercise": {
      if (payload === null) await db.delete(exercise).where(eq(exercise.id, id));
      else {
        const row = value(payload as Json) as typeof exercise.$inferInsert;
        await db.insert(exercise).values(row).onConflictDoUpdate({ target: exercise.id, set: row });
      }
      return;
    }
    case "body": {
      if (payload === null) await db.delete(bodyMetric).where(eq(bodyMetric.id, id));
      else {
        const row = value(payload as Json) as typeof bodyMetric.$inferInsert;
        await db
          .insert(bodyMetric)
          .values(row)
          .onConflictDoUpdate({ target: bodyMetric.id, set: row });
      }
      return;
    }
    case "setting": {
      if (payload === null) await db.delete(setting).where(eq(setting.key, id));
      else {
        const row = value(payload as Json) as typeof setting.$inferInsert;
        await db.insert(setting).values(row).onConflictDoUpdate({ target: setting.key, set: row });
      }
      return;
    }
    case "bp": {
      if (payload === null) await db.delete(bloodPressure).where(eq(bloodPressure.id, id));
      else {
        const row = value(payload as Json) as typeof bloodPressure.$inferInsert;
        // The scan it came from may have been deleted on this device.
        if (row.scanId && !(await exists(db, bodyScan, row.scanId))) row.scanId = null;
        await db
          .insert(bloodPressure)
          .values(row)
          .onConflictDoUpdate({ target: bloodPressure.id, set: row });
      }
      return;
    }
    case "scan": {
      await db.delete(bodyScanSegment).where(eq(bodyScanSegment.scanId, id));
      if (payload === null) {
        await db.delete(bodyScan).where(eq(bodyScan.id, id));
        return;
      }
      const { scan, segments } = payload as { scan: Json; segments: Json[] };
      const row = value(scan) as typeof bodyScan.$inferInsert;
      await db.insert(bodyScan).values(row).onConflictDoUpdate({ target: bodyScan.id, set: row });
      if (segments.length > 0) {
        await db
          .insert(bodyScanSegment)
          .values(segments.map((g) => value(g) as typeof bodyScanSegment.$inferInsert));
      }
      return;
    }
    case "template": {
      await db.delete(templateExercise).where(eq(templateExercise.templateId, id));
      if (payload === null) {
        await db.delete(workoutTemplate).where(eq(workoutTemplate.id, id));
        return;
      }
      const { template, items } = payload as { template: Json; items: Json[] };
      const row = value(template) as typeof workoutTemplate.$inferInsert;
      await db
        .insert(workoutTemplate)
        .values(row)
        .onConflictDoUpdate({ target: workoutTemplate.id, set: row });
      if (items.length > 0) {
        await db
          .insert(templateExercise)
          .values(items.map((i) => value(i) as typeof templateExercise.$inferInsert));
      }
      return;
    }
    case "workout": {
      await db.delete(workoutExercise).where(eq(workoutExercise.workoutId, id));
      if (payload === null) {
        await db.delete(workout).where(eq(workout.id, id));
        return;
      }
      const {
        workout: root,
        exercises,
        sets,
      } = payload as {
        workout: Json;
        exercises: Json[];
        sets: Json[];
      };
      const row = value(root) as typeof workout.$inferInsert;
      // A template deleted on this device may still be named by the workout.
      if (row.templateId && !(await exists(db, workoutTemplate, row.templateId)))
        row.templateId = null;
      await db.insert(workout).values(row).onConflictDoUpdate({ target: workout.id, set: row });
      if (exercises.length > 0) {
        await db
          .insert(workoutExercise)
          .values(exercises.map((e) => value(e) as typeof workoutExercise.$inferInsert));
      }
      if (sets.length > 0) {
        await db.insert(setEntry).values(sets.map((s) => value(s) as typeof setEntry.$inferInsert));
      }
      return;
    }
  }
}

async function setClock(db: DbOrTx, type: string, id: string, hlc: string) {
  await db
    .insert(syncClock)
    .values({ aggregateType: type, aggregateId: id, hlc })
    .onConflictDoUpdate({ target: [syncClock.aggregateType, syncClock.aggregateId], set: { hlc } });
}

async function localClock(db: DbOrTx, type: string, id: string): Promise<string | null> {
  const [row] = await db
    .select({ hlc: syncClock.hlc })
    .from(syncClock)
    .where(and(eq(syncClock.aggregateType, type), eq(syncClock.aggregateId, id)));
  return row?.hlc ?? null;
}

// ---------------------------------------------------------------- outgoing

export interface Outgoing {
  readonly changes: Change[];
  /** Outbox entries to acknowledge once the server has the changes. */
  readonly receipt: readonly { type: string; id: string; seq: number }[];
}

/** Changes recorded in the outbox, each stamped with a new clock. */
export async function collectChanges(db: Db, nowMs = Date.now()): Promise<Outgoing> {
  return db.transaction(async (tx) => {
    const pending = await tx.select().from(syncOutbox).orderBy(asc(syncOutbox.seq));
    let clock = await lastClock(tx);
    const changes: Change[] = [];
    for (const entry of pending) {
      clock = tick(clock, nowMs);
      const hlc = encodeHlc(clock);
      const type = entry.aggregateType as AggregateType;
      changes.push({
        type,
        id: entry.aggregateId,
        hlc,
        payload: await exportAggregate(tx, type, entry.aggregateId),
      });
      await setClock(tx, type, entry.aggregateId, hlc);
    }
    await setSyncState(tx, "clock", encodeHlc(clock));
    return {
      changes,
      receipt: pending.map((p) => ({ type: p.aggregateType, id: p.aggregateId, seq: p.seq })),
    };
  });
}

/** Clears outbox entries that were sent, unless the aggregate changed again since. */
export async function acknowledgeChanges(db: DbOrTx, receipt: Outgoing["receipt"]): Promise<void> {
  for (const entry of receipt) {
    await db
      .delete(syncOutbox)
      .where(
        and(
          eq(syncOutbox.aggregateType, entry.type),
          eq(syncOutbox.aggregateId, entry.id),
          eq(syncOutbox.seq, entry.seq),
        ),
      );
  }
}

/** The number of aggregates waiting to be pushed. */
export async function pendingCount(db: DbOrTx): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(syncOutbox);
  return row?.count ?? 0;
}

// ---------------------------------------------------------------- incoming

/**
 * Applies changes from other devices by the merge rule, in one transaction, without recording
 * them in the outbox. An aggregate with an unpushed local change keeps it: that change will get a
 * later clock when it is pushed, so every device ends with it. Returns how many were applied.
 */
export async function applyChanges(
  db: Db,
  changes: readonly Change[],
  nowMs = Date.now(),
): Promise<number> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('fit.applying', 'on', true)`);
    let clock = await lastClock(tx);
    let applied = 0;
    for (const change of [...changes].sort((a, b) => order(a.type) - order(b.type))) {
      if (order(change.type) < 0) continue;
      clock = receive(clock, decodeHlc(change.hlc), nowMs);
      const [pending] = await tx
        .select({ seq: syncOutbox.seq })
        .from(syncOutbox)
        .where(
          and(eq(syncOutbox.aggregateType, change.type), eq(syncOutbox.aggregateId, change.id)),
        );
      if (pending) continue;
      if (!remoteWins(await localClock(tx, change.type, change.id), change.hlc)) continue;
      await importAggregate(tx, change.type as AggregateType, change.id, change.payload);
      await setClock(tx, change.type, change.id, change.hlc);
      applied++;
    }
    await setSyncState(tx, "clock", encodeHlc(clock));
    return applied;
  });
}

// ---------------------------------------------------------------- snapshots

async function aggregateIds(db: DbOrTx): Promise<[AggregateType, string][]> {
  const ids: [AggregateType, string][] = [];
  for (const r of await db.select({ id: setting.key }).from(setting)) ids.push(["setting", r.id]);
  for (const r of await db.select({ id: exercise.id }).from(exercise)) ids.push(["exercise", r.id]);
  for (const r of await db.select({ id: bodyMetric.id }).from(bodyMetric)) ids.push(["body", r.id]);
  for (const r of await db.select({ id: bodyScan.id }).from(bodyScan)) ids.push(["scan", r.id]);
  for (const r of await db.select({ id: bloodPressure.id }).from(bloodPressure))
    ids.push(["bp", r.id]);
  for (const r of await db.select({ id: workoutTemplate.id }).from(workoutTemplate)) {
    ids.push(["template", r.id]);
  }
  for (const r of await db.select({ id: workout.id }).from(workout)) ids.push(["workout", r.id]);
  return ids;
}

/**
 * Every aggregate with its clock (a new one where none exists yet), for the first device to turn
 * sync on. The outbox is cleared: the snapshot carries everything.
 */
export async function snapshotChanges(db: Db, nowMs = Date.now()): Promise<Change[]> {
  return db.transaction(async (tx) => {
    let clock = await lastClock(tx);
    const changes: Change[] = [];
    for (const [type, id] of await aggregateIds(tx)) {
      let hlc = await localClock(tx, type, id);
      if (hlc === null) {
        clock = tick(clock, nowMs);
        hlc = encodeHlc(clock);
        await setClock(tx, type, id, hlc);
      }
      changes.push({ type, id, hlc, payload: await exportAggregate(tx, type, id) });
    }
    await setSyncState(tx, "clock", encodeHlc(clock));
    await tx.delete(syncOutbox);
    return changes;
  });
}

/** Inserts rows in chunks, staying well under Postgres's limit on query parameters. */
async function insertAll(db: DbOrTx, table: Parameters<DbOrTx["insert"]>[0], rows: Json[]) {
  for (let i = 0; i < rows.length; i += 200) {
    await db.insert(table).values(rows.slice(i, i + 200));
  }
}

/**
 * Replaces this device's data with a snapshot from the server and the changes after it, for a
 * device joining sync. Two datasets are never merged. Everything is written in a few bulk inserts
 * in one transaction: applying aggregates one by one took several statements each, every one of
 * them written through to IndexedDB, and a join took tens of seconds on a slow device.
 */
export async function replaceWithSnapshot(
  db: Db,
  changes: readonly Change[],
  nowMs = Date.now(),
): Promise<void> {
  // The latest version of each aggregate wins, as it would one change at a time.
  const latest = new Map<string, Change>();
  for (const change of changes) {
    if (order(change.type) < 0) continue;
    const key = `${change.type}:${change.id}`;
    const current = latest.get(key);
    if (!current || change.hlc > current.hlc) latest.set(key, change);
  }
  const present = [...latest.values()].filter((c) => c.payload !== null);
  const of = (type: AggregateType) => present.filter((c) => c.type === type);
  const rows = (type: AggregateType) => of(type).map((c) => rowFromJson(c.payload as Json));
  const nested = (type: AggregateType, key: string) =>
    of(type).flatMap((c) => ((c.payload as Record<string, Json[]>)[key] ?? []).map(rowFromJson));
  const root = (type: AggregateType, key: string) =>
    of(type).map((c) => rowFromJson((c.payload as Record<string, Json>)[key] ?? {}));

  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('fit.applying', 'on', true)`);
    for (const table of [setEntry, workoutExercise, workout, templateExercise, workoutTemplate]) {
      await tx.delete(table);
    }
    await tx.delete(bloodPressure);
    await tx.delete(bodyScanSegment);
    await tx.delete(bodyScan);
    await tx.delete(bodyMetric);
    await tx.delete(setting);
    await tx.delete(exercise);
    await tx.delete(syncClock);
    await tx.delete(syncOutbox);

    await insertAll(tx, setting, rows("setting"));
    await insertAll(tx, exercise, rows("exercise"));
    await insertAll(tx, bodyMetric, rows("body"));
    const scans = root("scan", "scan");
    const scanIds = new Set(scans.map((r) => r.id));
    await insertAll(tx, bodyScan, scans);
    await insertAll(tx, bodyScanSegment, nested("scan", "segments"));
    // A reading or a workout may name a report or template that no longer exists.
    await insertAll(
      tx,
      bloodPressure,
      rows("bp").map((r) => (r.scanId && !scanIds.has(r.scanId) ? { ...r, scanId: null } : r)),
    );
    const templates = root("template", "template");
    const templateIds = new Set(templates.map((r) => r.id));
    await insertAll(tx, workoutTemplate, templates);
    await insertAll(tx, templateExercise, nested("template", "items"));
    await insertAll(
      tx,
      workout,
      root("workout", "workout").map((r) =>
        r.templateId && !templateIds.has(r.templateId) ? { ...r, templateId: null } : r,
      ),
    );
    await insertAll(tx, workoutExercise, nested("workout", "exercises"));
    await insertAll(tx, setEntry, nested("workout", "sets"));

    // Deleted aggregates keep their clock too, so an older version arriving later still loses.
    await insertAll(
      tx,
      syncClock,
      [...latest.values()].map((c) => ({ aggregateType: c.type, aggregateId: c.id, hlc: c.hlc })),
    );
    let clock = await lastClock(tx);
    for (const change of latest.values()) clock = receive(clock, decodeHlc(change.hlc), nowMs);
    await setSyncState(tx, "clock", encodeHlc(clock));
  });
}

/**
 * True when this device holds data of its own: anything beyond the untouched built-in library.
 * A device with its own data must confirm before a join replaces it.
 */
export async function hasOwnData(db: DbOrTx): Promise<boolean> {
  const { rows } = await db.execute<{ own: boolean }>(sql`
    select exists (select 1 from ${workout})
        or exists (select 1 from ${workoutTemplate})
        or exists (select 1 from ${bodyMetric})
        or exists (select 1 from ${bodyScan})
        or exists (select 1 from ${bloodPressure})
        or exists (select 1 from ${setting})
        or exists (
          select 1 from ${exercise}
          where ${exercise.builtinKey} is null or ${exercise.archivedAt} is not null
        ) as own
  `);
  return rows[0]?.own ?? false;
}
