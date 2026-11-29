# fit

[![CI](https://github.com/ductmOfficial/fit/actions/workflows/ci.yml/badge.svg)](https://github.com/ductmOfficial/fit/actions/workflows/ci.yml)

A local-first strength training log. Log a set in at most three taps, see your PRs and estimated
1RM over time, and keep the same data on your phone and laptop with end-to-end encrypted sync.
Everything is stored on the device first, so the app keeps working on a weak gym network.

`fit` does not give medical, injury or nutrition advice.

## What's inside

| Area        | Tools                                                                  |
| ----------- | ---------------------------------------------------------------------- |
| Monorepo    | [pnpm](https://pnpm.io) workspaces, [Turborepo](https://turborepo.com) |
| Language    | TypeScript 6 (strict), Node.js 24 LTS                                  |
| Lint/format | ESLint 10 (flat config, type-aware `typescript-eslint`), Prettier 3    |
| App         | Vite 8, React 19, TanStack Router and Query, Sen UI, Tailwind CSS 4    |
| Data        | PGlite (Postgres in WebAssembly) in a Web Worker, Drizzle ORM          |
| Testing     | Vitest 5, fast-check, Testing Library, v8 coverage                     |
| CI          | GitHub Actions, protected `main` branch (ruleset), Dependabot          |
| Conventions | Conventional Commits (commitlint + husky), PR template, issue forms    |

## Structure

```
.
├── apps/
│   └── web/                    # @fit/web: Vite + React app (TanStack Router, Sen UI, PGlite worker)
│       └── api/                # sync API as Vercel Functions
├── packages/
│   ├── core/                   # @fit/core: units, load steps, 1RM, volume (no dependencies)
│   ├── db/                     # @fit/db: Drizzle schema, migrations, exercise library on PGlite
│   ├── sync/                   # @fit/sync: clocks, merge rule, recovery code, encrypted batches
│   ├── eslint-config/          # @repo/eslint-config: `base`, `react`, `next`, `vite` flat configs
│   ├── prettier-config/        # @repo/prettier-config
│   └── typescript-config/      # @repo/typescript-config: base, node, react-library, nextjs, vite-app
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

## Commands

| Command                  | What it does                                        |
| ------------------------ | --------------------------------------------------- |
| `pnpm dev`               | App on http://localhost:3800                        |
| `pnpm build`             | Builds every package and app                        |
| `pnpm lint`              | ESLint, no warnings allowed                         |
| `pnpm typecheck`         | TypeScript without emitting                         |
| `pnpm test`              | Unit and component tests                            |
| `pnpm test:coverage`     | Tests with coverage thresholds                      |
| `pnpm e2e`               | Browser tests with Playwright and axe (build first) |
| `pnpm format` / `:check` | Prettier write / check                              |

Browser tests use Playwright's Chromium. To use an installed Chrome instead, set `CHROME_PATH`, for
example `CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" pnpm e2e`.

`pnpm dev` and `pnpm --filter @fit/web preview` also serve the sync API from memory, with the same
handlers as production on an in-memory database; the signup code is `local` unless `SIGNUP_CODE`
is set. Its data is gone when the server stops.

Data stays in the browser's IndexedDB (`idb://fit`) on port 3800; clearing site data for
`localhost:3800` starts from an empty library again.

On machines with little memory, add `--concurrency=2` to Turborepo commands, for example
`pnpm turbo run build --concurrency=2`.

## Contributing

Every change goes through a pull request with a Conventional Commits title; CI must be green
before it merges. See [docs/CONVENTIONS.md](docs/CONVENTIONS.md).

## License

[MIT](LICENSE)
