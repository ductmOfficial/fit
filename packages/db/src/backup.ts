import type { DbOrTx } from "./client";
import { rowFromJson, rowToJson } from "./rows";
import {
  bloodPressure,
  bodyMetric,
  bodyScan,
  bodyScanSegment,
  exercise,
  setEntry,
  setting,
  templateExercise,
  workout,
  workoutExercise,
  workoutTemplate,
} from "./schema";

export const BACKUP_VERSION = 2;
/** Versions this app can restore; version 1 predates the body metric tables. */
const READABLE_VERSIONS = new Set([1, 2]);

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
  bodyScan,
  bodyScanSegment,
  bloodPressure,
} as const;

type TableName = keyof typeof TABLES;
const TABLE_NAMES = Object.keys(TABLES) as TableName[];
const BODY_TABLES = new Set<TableName>(["bodyScan", "bodyScanSegment", "bloodPressure"]);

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
    data[name] = rows.map(rowToJson);
  }
  return { app: "fit", version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

/** Checks the outer shape of a parsed file; rows are checked by the database on restore. */
export function parseBackup(value: unknown): Backup {
  if (typeof value !== "object" || value === null || (value as { app?: unknown }).app !== "fit") {
    throw new BackupError("not-a-backup", "this file is not a fit backup");
  }
  const { version, exportedAt, data } = value as Record<string, unknown>;
  if (typeof version !== "number" || !READABLE_VERSIONS.has(version)) {
    throw new BackupError("unknown-version", `unsupported backup version ${String(version)}`);
  }
  // A version 1 file has no body metric tables; they start empty.
  const required = version === 1 ? TABLE_NAMES.filter((n) => !BODY_TABLES.has(n)) : TABLE_NAMES;
  if (
    typeof exportedAt !== "string" ||
    typeof data !== "object" ||
    data === null ||
    !required.every((name) => Array.isArray((data as Record<string, unknown>)[name]))
  ) {
    throw new BackupError("invalid-data", "the backup is missing tables");
  }
  const tables = data as Record<string, unknown>;
  const filled = Object.fromEntries(
    TABLE_NAMES.map((name) => [name, Array.isArray(tables[name]) ? tables[name] : []]),
  ) as Backup["data"];
  return { app: "fit", version: BACKUP_VERSION, exportedAt, data: filled };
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
        const rows = backup.data[name].map(rowFromJson);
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
