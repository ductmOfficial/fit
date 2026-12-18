# fit — product and technical specification

- Status: approved
- Date: 2026-11-29
- Source of truth for scope, data model and phases. Changes to this file go through a pull request and state the reason.

## 1. Goal and users

A strength-training log for one person, used on a phone at the gym (weak network, often one hand free). Watch workout apps record duration and heart rate but not sets, reps or load; `fit` fills that gap.

Goals:

- Log a set in **at most 3 taps**.
- See progress over time.
- Keep the same data on a phone and a laptop, with the cloud unable to read it.

| Screen          | Answers                                             |
| --------------- | --------------------------------------------------- |
| Metrics         | Where is my body heading, and what is due?          |
| Today           | What am I training today? Is a workout in progress? |
| Active workout  | What is the next set, and what did I do last time?  |
| Exercise detail | Am I getting stronger on this lift? What is my PR?  |
| History         | What did I train this week and this month?          |
| Body metrics    | Where is my body weight heading?                    |
| Settings › Sync | Is this device synced, and when was the last sync?  |

## 2. Scope

| Tier   | Features                                                                                                                                                                                                            |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MVP    | Exercise library · Workout templates · Logging sets/reps/load with optional RPE · Rest timer · History and PRs · Body weight · Progress charts · JSON backup/restore · Encrypted sync between devices · Offline PWA |
| Later  | Weekly programs · Manual cardio (duration, distance) · Progression suggestions (done) · Review summary (done, section 14) · Unlock sync with a passkey                                                              |
| Future | Import Apple Health `export.xml` to attach duration and heart rate to workouts · Expo app reusing `@fit/core`                                                                                                       |
| P5     | Body composition reports, blood pressure, tape measurements, training by body region, measurement reminders (section 13)                                                                                            |
| Out    | Meal plans and calorie goals · Medical or injury advice · Social features · Multiple users                                                                                                                          |

## 3. MVP features and acceptance criteria

| Feature          | Done when                                                                                                                                                                                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exercise library | About 40 built-in exercises in English and Vietnamese, each with a fixed id. Custom exercises can be added, edited and archived. An exercise with history can only be archived, never deleted (unit test).                                                                                     |
| Templates        | A template holds exercises with target sets, rep range and rest time; it can be edited and reordered, and a workout can start from it.                                                                                                                                                         |
| Logging          | A set is prefilled from the last session (or the template target), one load step up when every set reached the top of the template's rep range. **An E2E test counts clicks: an unchanged set takes 1 tap; changing the load by one step takes 3.** Closing the tab mid-workout loses nothing. |
| Rest timer       | Starts after each set. Computed from timestamps, not by counting intervals: locking the screen for 2 minutes and coming back shows the right time (fake-timer test). Vibrates or beeps while the app is open.                                                                                  |
| History and PRs  | Workouts listed by week, with a detail view. PRs for heaviest load, estimated 1RM and volume. A trophy appears as soon as a logged set beats a record, counting earlier sets of the same workout: repeating a new best is not a second record.                                                 |
| Body weight      | One value per day. Shown in kg or lb; a round trip through storage changes the shown value by at most 0.1.                                                                                                                                                                                     |
| Charts           | Estimated 1RM and volume per exercise, body weight over time. Each chart has a data table alternative; axe passes.                                                                                                                                                                             |
| JSON backup      | Export then restore into an empty database yields identical data (comparison test). A file with an unknown version is rejected with a clear message and nothing is overwritten.                                                                                                                |
| Sync             | Two browsers that log offline and then sync end with the same data (E2E, two contexts). Property test: changes applied in any order converge. The server stores only ciphertext. A new device joins with the recovery code and pulls everything.                                               |
| PWA              | With the network off, the app opens and a workout can be logged. The app requests persistent storage.                                                                                                                                                                                          |

## 4. Screens

1. **Today** (`/today`, "Train" in the navigation): workout in progress, templates, "Empty workout".
2. **Active workout**: one card per exercise with set rows (load · reps · RPE · ✓); rest-timer bar pinned to the bottom; large controls in the lower half for one-thumb use.
3. **Templates**: list and editor.
4. **Library**: searchable list; exercise detail with PRs, charts and history.
5. **History**: list by week and workout detail.
6. **Body metrics**: quick entry and chart; the metrics overview (§13.6) is the first page.
7. **Settings**: unit (kg/lb), load step, default rest, language, theme, backup/restore, **Sync** (turn on, show the recovery code once, join a device, status, "Sync now").

### Layout and style

| Width        | Navigation              | Content                                                                                                                              |
| ------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Under 768 px | Bottom bar, thumb reach | One column                                                                                                                           |
| 768–1279 px  | Top bar                 | Metrics in two columns                                                                                                               |
| 1280 px up   | Sidebar, 240 px, sticky | Metrics main column plus a 320 px side column, up to 1536 px; the body pages and report pages use the full width; other pages 896 px |

The metrics rows follow the width of the main column, not the screen: one column under 672 px, two
from 672 px, weighted side by side from 896 px.

Sen UI's system font and neutrals, with Barlow Condensed (self-hosted, OFL) for headline numbers
and hero titles. Cards sit one step above the page (`--fit-page`, `--fit-card`, `--fit-line`):
16 px corners, 1 px hairline, no shadow, 20 px padding, 24 px between cards on a desktop. Type: page
title 28/600, headline numbers 32–48/700 condensed with tabular digits, card titles 16/600, body 14,
notes 13 muted.

The accent is lime (`#a3e635`), used for fills, the active navigation item and focus rings; as text
on a light page it is the darker `#3f6212`. Colour otherwise carries meaning only: blue for data and
lean mass, orange for fat and out of range, green for good or reached, red for lean mass lost. Every
card title has an icon tile in the colour of what it holds (fat orange, muscle blue, heart red, goal
lime).

Overview pages open on a dark hero that stays dark in both themes: an eyebrow, the title, up to four
headline figures and a drawn SVG of barbell plates with a rising line (no photo, nothing to license,
works offline). It fades out behind the text and is laid out by the hero's own width.

| Page                 | Headline figures                                              |
| -------------------- | ------------------------------------------------------------- |
| Train                | Workouts and volume this week, the last workout; start/resume |
| Active workout       | Time so far, sets done                                        |
| History              | Workouts and volume in the last 4 weeks, average length       |
| Workout              | Length, working sets, volume, records set                     |
| Exercise             | Heaviest, best estimated 1RM, best session volume, sessions   |
| Body weight          | Latest, change since the first entry, weigh-ins               |
| Reports and a report | See 13.1                                                      |
| Blood pressure       | Home average over 7 days, latest reading, readings            |
| Tape                 | Waist and its change, waist/hip, waist/height                 |
| Training by region   | Hard sets per region in the last 7 days                       |

Working pages (library, settings, forms, the metrics overview) keep a light title: a lime eyebrow over
a condensed heading. Content sits in cards with an icon tile; on a wide screen the body pages put the
entry form beside the chart. Dated rows start with a day-over-month tile. A report's regions are
shown on a front-view body figure, each region shaded by its lean gain. One primary button a page;
targets stay 44 px on every screen, and a set row fits a 375 px screen with a three-digit load.

## 5. Data model

Measurements are integers in the smallest unit: load in grams, distance in metres, time in seconds, lengths in millimetres. RPE is stored ×10 (8.5 → 85).

### Local database (PGlite)

Every synced table has a text `id`: a random UUID created on the device, or a fixed id where two devices create the same row (built-in exercises, body metrics per day, settings). Aggregate roots also carry `updated_at` and `deleted_at` (tombstone); child rows travel with their root ([ADR 0003](adr/0003-sync-ready-keys.md)).

| Table               | Main columns                                                                                                                                                        | Sync aggregate         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `exercise`          | `builtin_key` (null for custom), `name`, `kind` (`strength` / `cardio`), `equipment`, `muscle_group`, `archived_at`                                                 | own                    |
| `workout_template`  | `name`, `notes`, `position`, `archived_at`                                                                                                                          | template with its rows |
| `template_exercise` | `template_id` → template (cascade), `exercise_id` → exercise, `position`, `target_sets`, `reps_min`, `reps_max`, `rest_s`                                           | template with its rows |
| `workout`           | `template_id` → template (set null), `started_at`, `ended_at`, `notes`                                                                                              | **one workout, whole** |
| `workout_exercise`  | `workout_id` → workout (cascade), `exercise_id` → exercise (restrict), `position`                                                                                   | one workout, whole     |
| `set_entry`         | `workout_exercise_id` → workout_exercise (cascade), `position`, `kind` (`warmup` / `working`), `weight_g`, `reps`, `rpe_x10`, `duration_s`, `distance_m`, `done_at` | one workout, whole     |
| `body_metric`       | `measured_on` date, `kind` (`weight` in the MVP), `value`; unique (`measured_on`, `kind`)                                                                           | own                    |
| `setting`           | `key`, `value` jsonb: unit, load step, default rest                                                                                                                 | own                    |
| `sync_outbox`       | `aggregate_type`, `aggregate_id`; written by triggers                                                                                                               | local only             |
| `sync_clock`        | `aggregate_type`, `aggregate_id`, `hlc`                                                                                                                             | local only             |
| `sync_state`        | `device_id`, `last_seq`, wrapped data key                                                                                                                           | local only             |

Theme and language live in `localStorage` and belong to the device. PRs and 1RM are computed by `@fit/core`, not stored; a cache table is added only if measurements show it is needed. Bodyweight exercises record added load in `weight_g`.

### Server database (Postgres)

| Table       | Columns                                                                  |
| ----------- | ------------------------------------------------------------------------ |
| `spaces`    | `id`, `auth_hash` (SHA-256 of the auth key), `wrapped_key`, `created_at` |
| `changes`   | `seq`, `space_id`, `device_id`, `iv`, `ciphertext`, `created_at`         |
| `snapshots` | `space_id`, `seq`, `iv`, `ciphertext`                                    |

## 6. Sync design

- **Capture**: `AFTER INSERT OR UPDATE OR DELETE` triggers write the aggregate of each changed row to `sync_outbox`; the code that writes data does not change. Remote changes are applied with `SET LOCAL fit.applying = 'on'`, which the triggers check, so they are not sent back.
- **Conflicts**: per aggregate, the version with the larger hybrid logical clock (wall time, counter, device id) wins, a delete included. A workout always travels with all its exercises and sets, so it never arrives half-written.
- **Keys**: a random 256-bit data key encrypts everything. A 128-bit recovery code, through HKDF-SHA-256, derives (a) a key that wraps the data key (AES-KW) and (b) an auth key; the server stores only the hash of the auth key. A batch is serialised to JSON, gzipped (`CompressionStream`) and encrypted with AES-256-GCM under a fresh 96-bit IV. A passkey added later wraps the same data key, so nothing else changes.
- **Server**: functions under `apps/web/api/` on the same domain as the app. `POST /api/space` (requires `SIGNUP_CODE`), `GET /api/space/key`, `POST /api/sync/push` (batches up to 1 MB), `GET /api/sync/pull?after=<seq>`, snapshot upload and download. Requests carry `Authorization: Bearer <auth key>`.
- **Joining**: a new device downloads the latest snapshot, then pulls later changes. A device that already has data must choose to replace it, and the app downloads a backup first. Two datasets are never merged.
- **Cadence**: push a few seconds after each write; pull when the app opens, when the tab becomes visible and every 5 minutes.
- **What the server sees**: number of devices, time and size of each batch. It never sees exercises, loads, notes or body metrics.

## 7. Tech stack

Versions follow the lockfile of the existing projects; no major upgrades. New dependencies are pinned exactly and must be at least 14 days old.

| Choice                                                 | Version                       | Reason                                                                |
| ------------------------------------------------------ | ----------------------------- | --------------------------------------------------------------------- |
| Node / pnpm / Turborepo / TypeScript (strict)          | 24 / 12.14 / 2.11 / 6.0       | Same toolchain as the template                                        |
| Vite SPA + React                                       | 8.3 / 19.3                    | Local-first; static hosting plus a few functions; no SSR needed       |
| TanStack Router / Query                                | 1.170 / 5.108                 | Typed routes; query invalidation after writes, broadcast across tabs  |
| PGlite in a Web Worker + Drizzle                       | 0.5.17 / 0.45.4 (kit 0.31)    | Real SQL on the device, same migrations in the browser and Node tests |
| Sen UI + React Aria Components + Tailwind              | 0.5.0 / 1.22 / 4.3            | Shared UI library; missing components are written in the app first    |
| react-hook-form + zod                                  | 7.91 / 4.6                    | Forms and backup validation                                           |
| vite-plugin-pwa                                        | 2.0                           | Offline shell and install                                             |
| Server: `pg` + Drizzle on Neon (Postgres)              | `pg` 8.23                     | Ciphertext store; WebCrypto from Node 24, no crypto dependency        |
| Vitest + fast-check, Testing Library, Playwright + axe | 5.1 / 4.10, 16.3, 1.65 / 4.14 | Unit, property, component, E2E and accessibility tests                |

Charts are hand-written SVG; no chart library.

**Proposed for Sen UI**: NumberField/Stepper (`apps/web/src/components/number-input.tsx` for now), SegmentedControl, Switch, Toast.

## 8. Repository layout

```
apps/web            Vite PWA; apps/web/api/ holds thin server functions
packages/core       @fit/core — pure: units, rounding to load steps, 1RM (Epley), volume, PRs, progression rules
packages/sync       @fit/sync — pure: HLC, merge rule, encryption, batch format; used by client and server
packages/db         @fit/db — local and server schema, migrations, outbox triggers, queries, backup, seed
packages/*-config   shared ESLint, Prettier and TypeScript configs
```

Pure packages import neither React nor any framework, and keep coverage above 90%.

## 9. Phases

Estimates assume about 4 hours per week.

| Phase             | Content                                                                                                                                     | Hours     | Done when                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------- |
| P0 Foundation     | CI (Verify + Browser), `@fit/core`, `@fit/db` (worker, migrations, seed, sync-ready schema), app shell (router, i18n, themes, Sen UI), ADRs | 12–15     | CI green; the app lists the exercise library from PGlite |
| P1 Logging        | Library, templates, active workout, rest timer, history                                                                                     | 20–25     | E2E logs a full workout within the 3-tap criterion       |
| P2 Progress       | PRs, charts, body weight, JSON backup/restore                                                                                               | 12–16     | Section 3 criteria met; pure package coverage above 90%  |
| P3 Sync           | `@fit/sync`, outbox, server functions, snapshots, Sync screen                                                                               | 18–25     | Sync criteria in section 3 met                           |
| P4 PWA and polish | Offline install, demo mode, accessibility pass, README, deployment                                                                          | 10–12     | Logging works offline; Lighthouse passes                 |
| **Total**         |                                                                                                                                             | **72–93** |                                                          |

If time runs short, cut demo mode first, then "Later" features. Tests, README and core features stay.

## 10. Testing and quality

- `@fit/core`, `@fit/sync`: coverage above 90%; property tests with fast-check (unit round trips do not drift, PRs never decrease, sync converges under any delivery order).
- `@fit/db` and server functions: tests on PGlite in Node; no test needs a hosted database.
- Components: Vitest + Testing Library.
- E2E: Playwright + axe at 390 px width, light and dark, English and Vietnamese, click counting, two contexts syncing through a local server. axe runs on every page both empty and with the demo's sample data.
- Size: the build fails above 210 kB gzipped JavaScript for the first load or 120 kB for any chunk.
- Every pull request: format, lint, typecheck, test, build green. Target WCAG 2.2 AA.

## 11. Risks, legal and privacy

- **Lost recovery code**: the cloud copy becomes unreadable; each device keeps its own data. The app asks the user to confirm the code is saved before sync turns on.
- **Metadata**: the server can infer training times from batch timestamps. Accepted and documented.
- **Safari storage eviction**: non-installed sites can lose IndexedDB data after a period of no use. Mitigations: request persistent storage, prompt to install, sync.
- **First load**: PGlite downloads about 15 MB; the service worker caches it afterwards.
- **Health data**: no analytics or error tracking in the MVP; no personal data in URLs, logs or calendar titles; backup export warns that the file contains health data. Secrets live only in the hosting provider's settings.
- **Content**: exercise names and descriptions are written for this project, not copied from other databases.
- **Not medical advice**: progression suggestions are simple rules and say so.
- **Review summary**: the text holds health data. The app never sends it; the page says so and
  asks the user to paste it only into a service they trust.

## 12. Assumptions

- One user.
- Default unit kg; load step 2.5 kg / 5 lb.
- Weeks start on Monday; dates use the device time zone.
- MIT licence.

## 13. Phase 5: body metrics

P5 starts from the measurements a lifter already collects (body composition reports from a
bioimpedance station or scale, blood pressure readings, tape measurements) and stores them in full,
with the conditions they were taken in, so that later readings can be compared fairly. It then puts
regional lean mass next to the training each region received.

### 13.1 Body composition reports

A report (`body_scan`) is one visit to a bioimpedance station or scale, an aggregate of its own with
up to five regional rows (`body_scan_segment`: arms, trunk, legs).

| Group          | Fields                                                                                                                                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When and where | `measured_at`, `device`, `device_version`, `location`                                                                                                                                                          |
| Conditions     | `fasted`, `minutes_since_caffeine`, `note`                                                                                                                                                                     |
| Basics         | `weight_g` (required), `height_mm`, `body_score`, `body_type` (the device's label)                                                                                                                             |
| Composition    | `smm_g`, `fat_mass_g`, `pbf_x10`, `lean_mass_g`, `protein_g`, `protein_pct_x10`, `mineral_g`, `water_ml`, `water_pct_x10`, `muscle_pct_x10`, `smi_x10`, `visceral_level`, `whr_x100`, `bmi_x10`, `obesity_pct` |
| Energy         | `bmr_kcal`, `maintenance_kcal`                                                                                                                                                                                 |
| Device goal    | `target_weight_g`, `adjust_weight_g`, `adjust_muscle_g`, `adjust_fat_g`                                                                                                                                        |
| Device ranges  | `ranges` (per field `{low, high}`; they shift slightly between visits, so each report keeps its own)                                                                                                           |
| Per region     | `lean_g`, `fat_g` (shown and entered to 0.01 kg), `lean_imbalance_x10`, `fat_verified` (false when regional fat came from an unverified summary)                                                               |

- Saving a report also saves its weight as that day's body weight when the day has none yet
  (a checkbox, on by default).
- Screens: list (hero with fat and muscle change since the first report and when the next is due,
  trend lines for weight, fat, muscle and body fat, then the reports, newest first, with the change
  from the one before and a flag when conditions differ), detail (hero with conditions and the four
  key figures, each value against the device's range, regions on a body figure, energy, the blood
  pressure taken at the station, the device's goal, and all values grouped), comparison of two
  reports including the quality of the weight change (share of fat and lean in it), and an entry
  form with the optional fields folded away.
- Two reports taken with a different device version or in different conditions are flagged as not
  directly comparable.
- Filling a report from a template: the entry form offers a JSON template (`fit-body-scan/1`) with
  a short brief and what each key means in English and Vietnamese, to copy for an AI assistant to
  fill in from the station's PDF or web page. The filled template is pasted back and fills the
  form, never saves it: the brief says how printed bands such as "< 10%" and "> 20%" become
  `[low, high]`, keys carry the station's units (kg, cm, %, L, kcal) and become the reader's
  unit, code fences and text around the JSON are ignored, and anything unreadable (not a number,
  below zero, not a date, an unknown key) is left out and listed. The app calls no AI service.

### 13.2 Blood pressure

One reading (`blood_pressure`) is an aggregate: `measured_at`, `systolic`, `diastolic`, `pulse`,
`location` (home, station, clinic, other), `device`, `minutes_since_caffeine`, `arm`, `scan_id`
(the station reading of a report), `note`. Systolic 60–260, diastolic 30–160 and below systolic,
pulse 25–250.

Screens: quick entry, list, a chart by location, the seven-day average of home readings, and a
reference line at 135/85 labelled as the home reference. No other judgement is made.

### 13.3 Tape measurements

Daily values in `body_metric` with the kinds `chest`, `waist`, `hip`, `shoulder_circumference` and
`shoulder_width` (millimetres) and a `note`. Waist-to-hip and waist-to-height (height from the
latest report) are derived.

### 13.4 Training by body region

Regions follow the bioimpedance split: trunk (chest, back, shoulders, core), arms (biceps, triceps)
and legs (quads, hamstrings, glutes, calves). Each built-in exercise carries region weights in code
(primary 1, secondary 0.5; for example the bench press is trunk 1, arms 0.5); a custom exercise
counts fully for the region of its muscle group. Hard sets per week per region are done working
sets times the weight.

For each interval between two consecutive reports, a screen shows the change in regional lean mass
next to the average weekly sets of that region; changes within the device's error read as
"no change". Intervals without logged training say so.

### 13.5 Measurement reminders

Defaults: station every two weeks, tape every two weeks (morning, before eating), home blood
pressure twice a week; adjustable in Settings. The metrics page and the Weight section show what is due or overdue, and an
`.ics` file adds repeating events to a calendar with neutral titles and no personal data.
Only home readings count for blood pressure: a station or clinic reading is not the routine.
The first event falls on the due day at 07:00, or tomorrow when a measurement is already due.

### 13.6 Metrics overview

The app opens on the body metrics at `/`. The navigation reads Metrics · Train · History · Library ·
Settings; Metrics stays marked on every `/body` page. Top to bottom, every block computed from the
device's data and linking to its detail page:

1. Title with the number and span of reports, "Add a report", links to the body sections, and a chip
   per measurement saying when it is due. When the main column is wide enough the blocks below
   share rows by weight (composition and goals 7 : ranges 5, then regions 4 : blood pressure 5 :
   tape 3), so a block without data leaves no hole.
2. Four tiles for weight, fat mass, skeletal muscle and body fat, each with its change since the
   first report and a sparkline. A muscle change under 1 kg reads as within the scale's error.
3. Weight split into lean and fat, one bar per report (last four), with the change since the first.
4. The latest report against the device's normal ranges, the first report as a grey dot.
5. Lean mass change by region, and blood pressure as systolic against diastolic (home dots, station
   or clinic squares, dashed 135/85 home reference) with the 30-day home average.
6. Progress to goals: the scale's target weight, and fat mass and body fat down to the top of the
   normal range when they start above it. The pace per week comes from the first and latest
   reports; the estimate follows fat until it is in range, then the target weight.
7. The latest tape day with the waist-to-hip ratio.

From 1280 px a side column, sticky on scroll, replaces the chips: what is due as a list, and quick
entry for today's weight (it replaces a weight already saved today) and a home blood pressure
reading taken now. Each entry shows what it saved and the page updates at once.

With no report the page invites the first one (and the demo). Blocks appear together once every
query has settled, and a block without data is left out.

### 13.7 Rules

Measurements stay integers in the smallest unit; data stays on the device unless sync is on; the
demo and tests use made-up numbers only; the app gives no diagnosis and no nutrition advice.

| PR  | Branch                       | Content                                                        |
| --- | ---------------------------- | -------------------------------------------------------------- |
| 1   | `feat/body-schema`           | Tables, capture triggers, sync aggregates, backup version 2    |
| 2   | `feat/body-scans`            | Report entry, list, detail, comparison, comparability warning  |
| 3   | `feat/blood-pressure`        | Quick entry, chart, home average                               |
| 4   | `feat/tape-measurements`     | Tape measurements and derived ratios                           |
| 5   | `feat/region-training`       | Region weights, sets per region, comparison by report interval |
| 6   | `feat/measurement-reminders` | Due status, `.ics`, reminder settings                          |
| 7   | `feat/metrics-home`          | Metrics overview as the first page, sample body data in demo   |
| 8   | `feat/desktop-layout`        | Sidebar, dashboard grid and side column from 1280 px, cards    |

## 14. Review summary

`/review`, linked from the metrics and history pages, writes one Markdown text for the user to
paste into an AI assistant of their choice, so it can assess where they stand and suggest what to
do next. The app calls no model and sends nothing.

- **Period**: last 4, 12 (default) or 26 weeks, or everything; weeks start on Monday. Weeks before
  the first workout ever logged are not counted as weeks without training. Body composition reports
  are always all listed, since they are few and their trend is the point.
- **Goals and background**: free text (up to 2000 characters) saved as the setting
  `reviewContext`, so it syncs and is backed up like other settings.
- **Content**: a request (assess the current state and the progress, training choices, risks, and a
  plan for the next 4–8 weeks; say how sure; ask first when something is missing; no diagnosis);
  the background; training (workouts per week, weeks without training, average length, weekly
  sets and volume, working sets per week by muscle group, each exercise's first, latest and best
  set with estimated 1RM, the last three workouts set by set); templates; body weight (first,
  latest, change per week, weekly averages); every report with its conditions, the latest report's
  values with the device's normal ranges, regional lean and fat; home blood pressure average and
  the latest readings; tape measurements.
- **Format**: in the app's language and mass unit; dates as YYYY-MM-DD and times on a 24-hour
  clock; tables in Markdown. Copy to the clipboard (with a hand-copy fallback) or download as
  `fit-review-<date>.md`.
