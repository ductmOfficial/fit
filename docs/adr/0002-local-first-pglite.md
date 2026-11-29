# ADR 0002: Local-first storage with PGlite in a Web Worker

- Status: accepted
- Date: 2026-11-29

## Context

The app is used at the gym, where the network is often weak or absent. Logging a set must never
wait for a server, and history queries (last session for an exercise, PRs over time, weekly
volume) are naturally SQL. Body metrics are health data and should stay on the device unless the
user turns sync on.

## Decision

- Run **PGlite** (Postgres compiled to WebAssembly) in a dedicated Web Worker through
  `PGliteWorker`, persisted to IndexedDB. One tab owns the database; other tabs proxy to it.
- Use **Drizzle** for the schema and queries in `@fit/db`. drizzle-kit generates SQL files; our own
  migrator applies them in order, each in a transaction, and records them in `__fit_migrations`.
  Vite and Vitest import the SQL as strings (`import.meta.glob`), so the same migrations run in
  the browser and in Node tests, with no filesystem.
- `@fit/db` is consumed as TypeScript source, not built: the raw SQL imports need the bundler.
- `openDb` migrates and then inserts any built-in exercise that is missing, on every start.
- Tests boot an in-memory PGlite per test; no test needs a hosted database.

## Consequences

- Logging and history work offline, with real constraints (checks, foreign keys) enforced on the
  device.
- The first load downloads about 15 MB of WebAssembly and data; the service worker caches it (P4).
- Each test file pays about 0.7 s per fresh database.
- Postgres on the device and on the server (sync, P3) share one SQL dialect.

## Alternatives

- **Dexie / raw IndexedDB**: smaller download, but no SQL; history and PR queries would be
  hand-written and harder to test.
- **SQLite WASM**: mature and smaller, but a different dialect from the server database.
- **Server-first** (API + cache): simplest code, but logging fails on a weak network and data
  leaves the device by default.
