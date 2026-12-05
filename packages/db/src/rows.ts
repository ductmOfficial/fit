/** Columns stored as timestamps; JSON carries them as ISO strings. */
const TIMESTAMP_FIELDS = new Set([
  "createdAt",
  "updatedAt",
  "deletedAt",
  "archivedAt",
  "startedAt",
  "endedAt",
  "doneAt",
  "measuredAt",
]);

/** A row as plain JSON: dates become ISO strings. */
export function rowToJson(row: object): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([k, v]: [string, unknown]) => [
      k,
      v instanceof Date ? v.toISOString() : v,
    ]),
  );
}

/** The reverse of {@link rowToJson}, ready to insert with Drizzle. */
export function rowFromJson(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([k, v]) => [
      k,
      TIMESTAMP_FIELDS.has(k) && typeof v === "string" ? new Date(v) : v,
    ]),
  );
}
