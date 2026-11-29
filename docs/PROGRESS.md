# Progress

> Last updated: 2026-11-29
>
> Legend: ✅ done · 🔄 in progress · ⬜ not started

Scope and behaviour are in [SPEC.md](SPEC.md); working rules in [CONVENTIONS.md](CONVENTIONS.md).

## P0 · Foundation

| #   | Step                                                      | Branch                  | Status |
| --- | --------------------------------------------------------- | ----------------------- | ------ |
| 1   | Tailor the monorepo: drop the sample package and database | `chore/tailor-template` | ✅     |
| 2   | `@fit/core` units, 1RM and volume; ADR 0001               | `feat/core`             | ✅     |
| 3   | `@fit/db` schema, migrations, exercise seed; ADR 0002–3   | `feat/db`               | ✅     |
| 4   | App shell: router, locales, themes, Sen UI, library page  | `feat/web-shell`        | ⬜     |
| 5   | Browser CI job: Playwright and axe                        | `ci/browser`            | ⬜     |

## P1 · Logging

⬜ Not started.

## P2 · Progress and body metrics

⬜ Not started.

## P3 · Sync

⬜ Not started.

## P4 · PWA and polish

⬜ Not started.

## Decisions

| Decision                                  | Reason                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| No local PostgreSQL container             | The app stores data in PGlite on the device; tests run PGlite in Node     |
| Sync with a recovery code, passkeys later | Smallest secure design for one user; a passkey can wrap the same data key |

## Issues

None yet.
