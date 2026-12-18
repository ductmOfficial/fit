# Progress

> Last updated: 2026-12-06
>
> Legend: ✅ done · 🔄 in progress · ⬜ not started

Scope and behaviour are in [SPEC.md](SPEC.md); working rules in [CONVENTIONS.md](CONVENTIONS.md).

## P0 · Foundation

| #   | Step                                                      | Branch                  | Status |
| --- | --------------------------------------------------------- | ----------------------- | ------ |
| 1   | Tailor the monorepo: drop the sample package and database | `chore/tailor-template` | ✅     |
| 2   | `@fit/core` units, 1RM and volume; ADR 0001               | `feat/core`             | ✅     |
| 3   | `@fit/db` schema, migrations, exercise seed; ADR 0002–3   | `feat/db`               | ✅     |
| 4   | App shell: router, locales, themes, Sen UI, library page  | `feat/web-shell`        | ✅     |
| 5   | Browser CI job: Playwright and axe                        | `ci/browser`            | ✅     |

At the end of P0: 25 tests in `@fit/core` (100 % coverage), 23 in `@fit/db` (97 %), 28 unit and
component tests in `apps/web` (100 % lines), and 26 browser tests (desktop and phone, axe in light
and dark) against the real database in the browser.

## P1 · Logging

| #   | Step                                             | Branch               | Status |
| --- | ------------------------------------------------ | -------------------- | ------ |
| 1   | Library: add, edit, archive and delete exercises | `feat/exercise-crud` | ✅     |
| 2   | Workout templates: list and editor               | `feat/templates`     | ✅     |
| 3   | Active workout: log sets in at most three taps   | `feat/logging`       | ✅     |
| 4   | Rest timer from timestamps                       | `feat/rest-timer`    | ✅     |
| 5   | History by week and workout detail               | `feat/history`       | ✅     |

## P2 · Progress and body metrics

| #   | Step                                         | Branch                 | Status |
| --- | -------------------------------------------- | ---------------------- | ------ |
| 1   | Personal records and a trophy on record sets | `feat/records`         | ✅     |
| 2   | Exercise page: records, charts and history   | `feat/exercise-detail` | ✅     |
| 3   | Body weight: daily entry and chart           | `feat/body-weight`     | ✅     |
| 4   | JSON backup and restore                      | `feat/backup`          | ✅     |

At the end of P1 and P2: 39 tests in `@fit/core` (100 % lines), 73 in `@fit/db` (99 %), 95 unit
and component tests in `apps/web` on a real in-memory database, and 56 browser tests (desktop and
phone, axe on every page in light and dark).

## P3 · Sync

| #   | Step                                                            | Branch              | Status |
| --- | --------------------------------------------------------------- | ------------------- | ------ |
| 1   | `@fit/sync`: clocks, merge rule, keys, sealed batches; ADR 0004 | `feat/sync-core`    | ✅     |
| 2   | Change capture: outbox triggers, export and apply aggregates    | `feat/sync-capture` | ✅     |
| 3   | Sync server handlers on a SQL interface                         | `feat/sync-server`  | ✅     |
| 4   | Sync in the app: turn on, join, push and pull, status           | `feat/sync-client`  | ✅     |

## P4 · PWA and polish

| #   | Step                                                         | Branch          | Status |
| --- | ------------------------------------------------------------ | --------------- | ------ |
| 1   | Offline app: service worker, install, update prompt, storage | `feat/pwa`      | ✅     |
| 2   | Demo mode with eight weeks of sample data in memory          | `feat/demo`     | ⬜     |
| 3   | Deployment config and the full README                        | `chore/release` | ⬜     |

At the end of P3 and P4, all code and tests are in place. Going live needs a Vercel project
(root `apps/web`, Node.js 24.x) and, for sync, a Postgres database with `DATABASE_URL` and
`SIGNUP_CODE` set (README, Deployment). Lighthouse on the local production build scores 100
for performance, accessibility, best practices and SEO on phone and desktop; it has not been
run against a deployment yet.

## P5 · Body metrics

| #   | Step                                                 | Branch                       | Status |
| --- | ---------------------------------------------------- | ---------------------------- | ------ |
| 1   | Tables, capture, sync and backup for body metrics    | `feat/body-schema`           | ✅     |
| 2   | Body composition reports                             | `feat/body-scans`            | ✅     |
| 3   | Blood pressure log                                   | `feat/blood-pressure`        | ✅     |
| 4   | Tape measurements                                    | `feat/tape-measurements`     | ✅     |
| 5   | Training by body region                              | `feat/region-training`       | ✅     |
| 6   | Measurement reminders                                | `feat/measurement-reminders` | ✅     |
| 7   | Metrics overview as the first page                   | `feat/metrics-home`          | ✅     |
| 8   | Desktop layout: sidebar, dashboard grid, side column | `feat/desktop-layout`        | ✅     |
| 9   | Fitness look: lime accent, hero, icons, report pages | `feat/fitness-look`          | ✅     |
| 10  | Fitness look on every other page                     | `feat/fitness-pages`         | ✅     |
| 11  | Count a new best once within a workout               | `fix/records-within-workout` | ✅     |
| 12  | Quality pass: axe with sample data, Lighthouse, size | `test/quality-pass`          | ✅     |
| 13  | Fill a report from a template filled in elsewhere    | `feat/scan-import`           | ✅     |
| 14  | Regional masses to 0.01 kg; station date and ranges  | `fix/scan-regions`           | ✅     |
| 15  | One-sided normal ranges read ≤ 9 or ≥ 30 kg          | `fix/one-sided-ranges`       | ✅     |

## P8 · Training plans

| #   | Step                                               | Branch                | Status |
| --- | -------------------------------------------------- | --------------------- | ------ |
| 1   | Progression suggestions: one load step up, and why | `feat/progression`    | ✅     |
| 2   | Review summary to paste into an assistant          | `feat/review-summary` | ✅     |
| 3   | Weekly programs                                    | `feat/programs`       | ⬜     |

## Decisions

| Decision                                                | Reason                                                                                                         |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| No local PostgreSQL container                           | The app stores data in PGlite on the device; tests run PGlite in Node                                          |
| Sync with a recovery code, passkeys later               | Smallest secure design for one user; a passkey can wrap the same data key                                      |
| Small typed message map instead of an i18n library      | Two languages and a few dozen strings; TypeScript checks that Vietnamese has every key                         |
| Settings page loads on demand                           | Its list-box code kept the main bundle above 500 kB; it is opened rarely                                       |
| Review summary is text the user copies, not an API call | No keys, no server and no third party in the app; the user picks the assistant and sees exactly what is shared |
| Review summary dates as YYYY-MM-DD and 24-hour times    | "12/11" reads differently in English and Vietnamese; an assistant cannot misread ISO dates                     |

| One workout in progress at a time | Starting again resumes it; a double tap never creates two workouts |
| Finishing removes sets not marked done | They were planned, not performed; history only holds what was lifted |
| Writes on one workout run in order | A `+` tapped twice reads the stored load each time, so no tap is lost |
| Rest derived from the last done set | `done_at` plus the exercise's rest gives the end time, so a reload or a locked screen never loses it; only ±15 s and Skip live in localStorage |
| Records count working sets with load and reps | Warm-ups and empty sets never set a record; a set is compared with sessions that started earlier |
| Hand-written SVG charts | One series per chart, a crosshair with arrow keys and the numbers as a table; no chart library in the bundle |
| Backup keeps tombstones and restores in one transaction | A restored database is the same database; any rejected row leaves the current data untouched |
| Built-in exercises are seeded without capture | They are the same everywhere; seeding on a new device must not overwrite another device's archive |
| An unpushed local change beats an incoming one | It gets a later clock when pushed, so every device still ends with the same version |
| The recovery code is kept on each device | It can be shown again to add a device; it is as secret as the data key and the data already stored there |
| Route constants instead of inline routes | A route written inside `addChildren([...])` typed every route id as `any`; links and params were unchecked |
| The app opens on the body metrics | Measurements are where the product starts; Train is one tap away and its page loads on demand |
| Rows weighted with flex, rows and range rows by container width | A missing block leaves no hole; the side column narrows the main column, so the screen width says too little |
| Hand-written SVG for the metrics overview too | Sparklines, range tracks and a scatter are a few lines each; the main bundle stays below 500 kB |
| Lime accent, orange kept for fat | Orange already meant fat and out of range; lime never appears as text on white, a darker green does |
| Drawn hero art, not a photo | No licence, nothing to download, sharp at every size and readable in both themes |
| Self-hosted display font | Barlow Condensed from fontsource is precached with the app, so figures look the same offline |
| Dark hero on overview pages only | Working pages (the library, forms, settings) keep a light title so the task stays in front |
| Body pages use the full width | Form and chart sit side by side, and switching tabs no longer changes the page width |
| Double progression, computed when read | Top of the rep range on every set adds one load step; the suggestion is worked out again from the last session and the template, so no column is needed |
| Report import fills the form, never saves | A misread value from an AI assistant is caught by the person checking it and by the form's own limits; no AI service is called |
| A bundle budget in the build | First load 210 kB and any chunk 120 kB gzipped; PGlite's WebAssembly is a fixed cost and not counted |

## Issues

| Date       | Issue                                                                           | Fix                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-29 | Finishing a workout left the app on an empty workout page                       | The page unmounted before React Query ran the `mutate` callback; navigate after `mutateAsync`                                          |
| 2026-11-29 | `pnpm install` stopped on esbuild's build script (from drizzle-kit)             | `allowBuilds: esbuild: false`; it ships prebuilt binaries                                                                              |
| 2026-12-06 | Every set that repeated a new best was flagged as a record                      | Sets were compared with earlier sessions only; `sessionRecords` also counts earlier sets of the workout                                |
| 2026-12-06 | The links between reports were named differently from their text                | The words "Earlier report" are visually hidden text inside the link, not an `aria-label`                                               |
| 2026-12-06 | `/robots.txt` returned the app page                                             | A real `robots.txt` in `public/`                                                                                                       |
| 2026-12-06 | Coloured text in a list row under the pointer fell below 4.5:1                  | Rows use a lighter hover colour, `--fit-row-hover`; the axe test hovers the first row                                                  |
| 2026-12-06 | In Vietnamese, the set row figures were named differently from their text       | The figure and its unit were two blocks with no space between ("107,5kg"); a space now separates them, and axe also runs in Vietnamese |
| 2026-12-12 | Regional lean and fat were rounded to 0.1 kg in the form and on the report page | They use two decimals as stations print them; editing a report no longer rounds them on save                                           |
