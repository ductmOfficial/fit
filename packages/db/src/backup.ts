import type { DbOrTx } from "./client";
import {
  bodyMetric,
  exercise,
  setEntry,
  setting,
  templateExercise,
  workout,
  workoutExercise,
  workoutTemplate,
} from "./schema";

export const BACKUP_VERSION = 1;

/**
 * Tables in the order they can be inserted (parents first). Tombstoned rows are kept, so a
 * restored database is the same database.
 */
const TABLES = {
  exercise,
  workoutTemplate,
  templateExercise,
  workout,
  workoutExercise,
  setEntry,
  bodyMetric,
  setting,
} as const;

type TableName = keyof typeof TABLES;
const TABLE_NAMES = Object.keys(TABLES) as TableName[];

/** Columns stored as timestamps; JSON carries them as ISO strings. */
const TIMESTAMP_FIELDS = new Set([
  "createdAt",
  "updatedAt",
  "deletedAt",
  "archivedAt",
  "startedAt",
  "endedAt",
  "doneAt",
]);

export interface Backup {
  readonly app: "fit";
  readonly version: number;
  readonly exportedAt: string;
  readonly data: Record<TableName, Record<string, unknown>[]>;
}

export class BackupError extends Error {
  constructor(
    readonly reason: "not-a-backup" | "unknown-version" | "invalid-data",
    message: string,
  ) {
    super(message);
    this.name = "BackupError";
  }
}

/** Every row of every table, ready for `JSON.stringify`. */
export async function exportBackup(db: DbOrTx, now = new Date()): Promise<Backup> {
  const data = {} as Backup["data"];
  for (const name of TABLE_NAMES) {
    const rows = (await db.select().from(TABLES[name])) as Record<string, unknown>[];
    data[name] = rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]),
      ),
    );
  }
  return { app: "fit", version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

/** Checks the outer shape of a parsed file; rows are checked by the database on restore. */
export function parseBackup(value: unknown): Backup {
  if (typeof value !== "object" || value === null || (value as { app?: unknown }).app !== "fit") {
    throw new BackupError("not-a-backup", "this file is not a fit backup");
  }
  const { version, exportedAt, data } = value as Record<string, unknown>;
  if (version !== BACKUP_VERSION) {
    throw new BackupError("unknown-version", `unsupported backup version ${String(version)}`);
  }
  if (
    typeof exportedAt !== "string" ||
    typeof data !== "object" ||
    data === null ||
    !TABLE_NAMES.every((name) => Array.isArray((data as Record<string, unknown>)[name]))
  ) {
    throw new BackupError("invalid-data", "the backup is missing tables");
  }
  return value as Backup;
}

function toRow(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([k, v]) => [
      k,
      TIMESTAMP_FIELDS.has(k) && typeof v === "string" ? new Date(v) : v,
    ]),
  );
}

/**
 * Replaces all data with the backup's, in one transaction: if any row is rejected, nothing
 * changes and a {@link BackupError} is thrown.
 */
export async function restoreBackup(db: DbOrTx, backup: Backup): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      for (const name of [...TABLE_NAMES].reverse()) await tx.delete(TABLES[name]);
      for (const name of TABLE_NAMES) {
        const rows = backup.data[name].map(toRow);
        // Insert in chunks to stay well under Postgres's parameter limit.
        for (let i = 0; i < rows.length; i += 500) {
          await tx.insert(TABLES[name]).values(rows.slice(i, i + 500));
        }
      }
    });
  } catch (error) {
    if (error instanceof BackupError) throw error;
    throw new BackupError("invalid-data", `the backup could not be restored: ${String(error)}`);
  }
}
