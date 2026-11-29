# Conventions

[`SPEC.md`](SPEC.md) is the source of truth for scope, data model and phases. Architecture decisions are recorded in `docs/adr/`.

## Toolchain

- Node 24 (`nvm use`), pnpm through Corepack, Turborepo. Use the versions pinned in the repository.
- TypeScript `strict`. Do not disable lint rules or skip tests to get a green build; if it is unavoidable, explain why in the pull request.
- On machines with little memory, run Turborepo with `--concurrency=2`, and database tests with `--maxWorkers=1`.

## Code

- Business logic lives in pure packages (`@fit/core`, `@fit/sync`) that import neither React nor any framework. Coverage stays above 90%.
- Measurements are integers in the smallest unit: grams, metres, seconds, millimetres. RPE is stored ×10. No floats in storage.
- Every synced table has a text UUID `id`, `updated_at` and `deleted_at`. Built-in rows use fixed ids.
- UI uses Sen UI when a suitable component exists. Otherwise write it in the app and add it to the "Proposed for Sen UI" list in the spec.
- Tests are written with the code: Vitest and Testing Library for units and components, Playwright and axe for end-to-end and accessibility. Target WCAG 2.2 AA, light and dark themes, English and Vietnamese.

## Dependencies

- Pin exact versions. Avoid releases younger than 14 days. State why a new dependency is needed in the pull request.
- Do not upgrade a major version as part of unrelated work.

## Privacy and secrets

- Never commit secrets, `.env*` files or real user data. Real data stays outside the repository.
- Body metrics and workouts are health data: keep them out of logs, error reports, URLs and calendar event titles.
- Images added to the repository must be created or converted locally and carry no third-party metadata.

## Git and pull requests

- Conventional Commits; wrap the body at 72 characters.
- One branch and one small pull request per step; each pull request builds on its own.
- Open pull requests with `gh pr create --fill-first` so the title comes from the first commit and passes the title check.
- Before merging: format, lint, typecheck, test and build are green, and CI (`Verify` and `Browser`) passes.
- Merge with `gh pr merge --rebase --delete-branch`. Never push directly to `main`.
- At the end of each phase, update `docs/PROGRESS.md`.
