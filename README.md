# fit

[![CI](https://github.com/ductmOfficial/fit/actions/workflows/ci.yml/badge.svg)](https://github.com/ductmOfficial/fit/actions/workflows/ci.yml)

A local-first strength training log. Log a set in one tap when the numbers match last time, see
your records and estimated 1RM over time, track body weight, and keep a phone and a laptop in step
with end-to-end encrypted sync. Everything is stored on the device first, so the app works on a weak
gym network, and offline once installed.

`fit` does not give medical, injury or nutrition advice.

## Features

- **Logging**: start from a template or an empty workout. Sets are prefilled from the last
  session; tap done to log, or step the load and reps with − and +. RPE and warm-ups are optional.
  When every set of a template exercise reached the top of its rep range last time, the load goes
  up one step and the reps go back to the bottom of the range, with a note saying why.
  A rest timer runs after each set and survives a reload or a locked screen.
- **Progress**: personal records (heaviest load, estimated 1RM, session volume) with a trophy on
  record sets, charts per exercise, and history by week.
- **Body metrics first**: the app opens on an overview of body composition reports, blood
  pressure and tape measurements: trends, the device's normal ranges, lean mass by region, goal
  progress with an estimate, and what is due to measure next. Each block opens its detail page.
  On a desktop it is a dashboard with a sidebar and a side column for what is due and quick entry
  of today's weight or a home blood pressure reading; on a phone, one column with the navigation at
  the bottom.
- **Report entry from a template**: copy a JSON template, have an AI assistant fill it in from the
  station's PDF or web page, and paste the answer back. It fills the form for a check before
  saving; values it cannot read are listed, not guessed.
- **Review summary**: a page that writes training, body weight, reports, blood pressure and tape
  measurements for the last 4, 12 or 26 weeks (or everything) into one Markdown text, with your
  goals and background and a request for an assessment and a plan. Copy it or download it as
  `.md` and paste it into an AI assistant you trust; it is built on the device and nothing is sent.
- **Body weight**: one value a day with a trend chart.
- **Your data**: JSON backup and restore; sync between devices with a recovery code, encrypted
  before it leaves the device; kg or lb; English and Vietnamese; light and dark.
- **Demo**: open `/?demo` for eight weeks of sample training and body data in memory.

How it is built and why: [docs/SPEC.md](docs/SPEC.md) and the decision records in
[docs/adr](docs/adr).

## What's inside

| Area        | Tools                                                                            |
| ----------- | -------------------------------------------------------------------------------- |
| Monorepo    | [pnpm](https://pnpm.io) workspaces, [Turborepo](https://turborepo.com)           |
| Language    | TypeScript 6 (strict), Node.js 24 LTS                                            |
| App         | Vite 8, React 19, TanStack Router and Query, Sen UI, Tailwind CSS 4, PWA         |
| Data        | PGlite (Postgres in WebAssembly) in a Web Worker, Drizzle ORM                    |
| Sync        | WebCrypto (AES-GCM, AES-KW, HKDF), Vercel Functions, Postgres                    |
| Testing     | Vitest 5, fast-check, Testing Library, Playwright, axe, v8 coverage              |
| Lint/format | ESLint 10 (flat config, type-aware `typescript-eslint`), Prettier 3              |
| CI          | GitHub Actions (Verify and Browser jobs), protected `main` (ruleset), Dependabot |

## Structure

```
.
├── apps/
│   └── web/                    # @fit/web: the app
│       ├── api/                # sync API as one Vercel Function
│       ├── e2e/                # Playwright and axe browser tests
│       ├── icons/              # SVG sources of the app icons (pnpm icons renders the PNGs)
│       └── src/                # routes, pages, components, database wiring
├── packages/
│   ├── core/                   # @fit/core: units, load steps, 1RM, volume, records (no dependencies)
│   ├── db/                     # @fit/db: Drizzle schema, migrations, queries, change capture
│   ├── sync/                   # @fit/sync: clocks, keys, sealed batches; /server for the handlers
│   ├── eslint-config/          # @repo/eslint-config
│   ├── prettier-config/        # @repo/prettier-config
│   └── typescript-config/      # @repo/typescript-config
├── docs/
│   ├── SPEC.md                 # scope, screens, data model, sync design, phases
│   ├── CONVENTIONS.md          # workflow, code, privacy rules
│   ├── PROGRESS.md             # build log: steps, decisions, issues
│   └── adr/                    # architecture decision records
└── .github/                    # CI, PR title check, Dependabot, ruleset, templates
```

## Setup

| Tool    | Version                    | Install                                 |
| ------- | -------------------------- | --------------------------------------- |
| Node.js | 24 (`.nvmrc`)              | `nvm install && nvm use` (or `fnm use`) |
| pnpm    | 12.14.0 (`packageManager`) | `corepack enable`                       |

`pnpm install` refuses other Node.js majors (`engineStrict`).

```bash
git clone https://github.com/ductmOfficial/fit.git
cd fit
nvm use
corepack enable
pnpm install          # also installs the commit-msg hook
```

## Running locally

```bash
pnpm dev              # http://localhost:3800
```

- Data lives in the browser's IndexedDB for `localhost:3800`. Clearing site data starts over, and
  another port is another, empty database.
- The first load downloads the database runtime (about 15 MB) and takes a few seconds.
- `pnpm dev` and `pnpm --filter @fit/web preview` (port 3801, the production build) also serve the
  sync API from memory, with the same handlers as production. The signup code is `local` unless
  `SIGNUP_CODE` is set; its data is gone when the server stops. To try sync, open the app in two
  browser profiles, turn sync on in one and join with the recovery code in the other.
- `http://localhost:3800/?demo` opens the demo; **Leave demo** returns to your data.

## Commands

| Command                            | What it does                                        |
| ---------------------------------- | --------------------------------------------------- |
| `pnpm dev`                         | App and local sync API on http://localhost:3800     |
| `pnpm build`                       | Builds every package and the app                    |
| `pnpm lint`                        | ESLint, no warnings allowed                         |
| `pnpm typecheck`                   | TypeScript without emitting                         |
| `pnpm test`                        | Unit and component tests                            |
| `pnpm test:coverage`               | Tests with coverage thresholds (CI runs this)       |
| `pnpm e2e`                         | Browser tests with Playwright and axe (build first) |
| `pnpm format` / `:check`           | Prettier write / check                              |
| `pnpm --filter @fit/web icons`     | Renders the PNG icons from `apps/web/icons`         |
| `pnpm --filter @fit/web db:server` | Creates the sync tables in `DATABASE_URL`           |

On machines with little memory, add `--concurrency=2` to Turborepo commands, for example
`pnpm turbo run build --concurrency=2`.

## Testing

- Unit and component tests run with `pnpm test`. Component tests use a real PGlite database in
  memory, and sync tests run the production handlers in the test process.
- `pnpm build` fails when the JavaScript grows past its budget: 210 kB gzipped for the first
  load and 120 kB for any chunk (`apps/web/scripts/check-bundle.ts`).
- Browser tests serve the production build on port 3801 and run on a desktop and a phone viewport,
  including axe in light and dark on empty pages and on pages full of sample data, offline use
  and two browsers syncing:

  ```bash
  pnpm build
  pnpm e2e
  ```

  They use Playwright's Chromium (`pnpm --filter @fit/web exec playwright install chromium`), or an
  installed Chrome through `CHROME_PATH`, as CI does:

  ```bash
  CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" pnpm e2e
  ```

## Deployment (Vercel and Postgres)

The app is a static build plus one function for sync. `apps/web/vercel.json` holds the build
settings: it builds from the repository root, serves `apps/web/dist`, rewrites every path except
`/api/` to `index.html`, caches the hashed files in `/assets` for a year and runs the function in
`sin1` (Singapore).

1. **Vercel project**: import the repository with **Root directory** `apps/web` and
   **Node.js 24.x** (set it before the first deployment; `apps/web/package.json` requires 24).
2. **Database** (only for sync): create a Postgres database (Neon, region Singapore) and create the
   tables once:

   ```bash
   DATABASE_URL="postgres://…" pnpm --filter @fit/web db:server
   ```

3. **Environment variables** in Vercel (Production; Preview too if previews should sync):

   | Variable       | Purpose                                                        |
   | -------------- | -------------------------------------------------------------- |
   | `DATABASE_URL` | Postgres connection string for the sync tables                 |
   | `SIGNUP_CODE`  | A long random string; whoever knows it can create a sync space |

4. Deploy. Without the variables the app still works on each device; only sync is unavailable.

Data belongs to the site that wrote it: the deployed app starts empty, and so does each preview.
To move data, download a backup in **Settings → Backup** on one site and restore it on the other,
or turn sync on and join from the other site.

## Sync

**Settings → Sync → Turn on sync** asks for the signup code, uploads an encrypted copy of your data
and shows a recovery code once. Save it in a password manager: it is the only way to open the copy
on the server. On another device, **Join with a recovery code**. Each device then syncs when the app
opens, when it comes back to the foreground, every five minutes and a few seconds after each
change. The server stores ciphertext and the hash of a token, nothing it can read
([ADR 0004](docs/adr/0004-encrypted-sync.md)).

## Troubleshooting

| Problem                                                    | Fix                                                                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `pnpm dev` fails with "Port 3800 is in use"                | Stop the other server; the port is fixed so the browser keeps the same database                         |
| The library says "Loading…" for a long time on first visit | The database runtime is downloading; later visits use the cache                                         |
| `pnpm install` stops with `ERR_PNPM_UNSUPPORTED_ENGINE`    | Switch to Node 24 (`nvm use`)                                                                           |
| `pnpm e2e` says the browser executable does not exist      | Install Playwright's Chromium or set `CHROME_PATH` (see Testing)                                        |
| An installed app does not show a new deployment            | It shows "A new version is ready" once the update has downloaded; choose **Reload**                     |
| Sync says it could not reach the server                    | Check the connection; it retries by itself. On a deployment, check `DATABASE_URL` and the function logs |
| Joining says the recovery code opens no sync space         | Check the code (dashes and case do not matter); a code from another deployment will not work            |

## Contributing

Every change goes through a pull request with a Conventional Commits title; CI (Verify and Browser)
must be green before it merges. See [docs/CONVENTIONS.md](docs/CONVENTIONS.md).

## License

[MIT](LICENSE)

The display font, Barlow Condensed, is bundled from `@fontsource/barlow-condensed` under the
[SIL Open Font License 1.1](https://openfontlicense.org).
