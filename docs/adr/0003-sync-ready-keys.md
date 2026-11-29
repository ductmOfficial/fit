# ADR 0003: Keys and tombstones that are ready for sync

- Status: accepted
- Date: 2026-11-29

## Context

Sync between devices arrives in P3, but the schema ships in P0. Rows created offline on two
devices must never collide, the same built-in row must be the same row everywhere, and a delete
must be able to travel like any other change. Changing primary keys after data exists would mean
rewriting every user's database.

## Decision

- **Text primary keys.** Rows the user creates get a random UUID on the device (`newId()`).
- **Fixed ids where two devices create "the same" row:**
  - built-in exercises: `builtin:<key>`; keys never change once released;
  - body metrics: `<kind>:<date>` (for example `weight:2026-11-29`), so logging the weight of a day
    on two devices updates one row instead of breaking the unique (day, kind) rule;
  - settings: their key.
- **Aggregate roots** (`exercise`, `workout_template`, `workout`, `body_metric`) carry `updated_at`
  (bumped by Drizzle on every update) and a `deleted_at` tombstone. The app hides tombstoned rows
  instead of deleting them.
- **Child rows** (`template_exercise`, `workout_exercise`, `set_entry`) have a UUID but no
  timestamps: they belong to their root and travel with it. A sync change for a workout carries the
  whole workout with all its exercises and sets, and applying it replaces the children. Any change
  to a child bumps its root's `updated_at`.
- `archived_at` (exercise, template) is a user-visible state and is separate from `deleted_at`.

This refines the specification, which first gave timestamps to every synced table; children do
not need them because they never travel alone.

## Consequences

- Offline inserts on any device never collide, and the P3 merge rule (the larger clock wins per
  aggregate) needs no schema change.
- Tombstones accumulate; P3 can purge them once every device has synced past them.
- Query functions must filter `deleted_at is null`; tests cover the exercise list.

## Alternatives

- **Serial integer keys**: smaller, but two offline devices would create the same id.
- **Hard deletes plus a separate deletion log**: no filtering in queries, but a second structure
  to keep consistent with the data.
- **Timestamps on every row**: matches row-level sync, which can deliver half a workout.
