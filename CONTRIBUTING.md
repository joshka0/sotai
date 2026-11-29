# Contributing to Sotai

Thank you for your interest. Bug reports, fixes and documentation
improvements are all welcome.

## Build it with agents

Sotai is vibe-coded: almost every line here was written by AI coding agents
under human direction. That is also how we expect you to contribute. Do not
hand-craft a feature for a week — point your agent (Claude Code, Cursor,
Codex or any other) at this repository, describe the scenario, let it read
[AGENTS.md](AGENTS.md) and [docs/HANDOFF.md](docs/HANDOFF.md), review what
it produces, check it in the browser and send the pull request. You stay
responsible for the result: you read the diff, you run the checks below, and
you can explain what changed.

Never worked this way? Read [AGENTS.md](AGENTS.md) for how the work is
organized here, then pick an issue on
[github.com/joshka0/sotai](https://github.com/joshka0/sotai/issues) and go for it.

## Before you start

- **A bug** — open an issue with the steps to reproduce it.
- **A small fix** — a pull request is enough.
- **A new feature or a change in behavior** — please open an issue first and
  describe the scenario. It saves you from writing code that cannot be
  accepted.
- **A vulnerability** — do not open an issue; see [SECURITY.md](SECURITY.md).

## How changes reach this repository

Open pull requests against `main` on
[github.com/joshka0/sotai](https://github.com/joshka0/sotai). CI runs the
typecheck, lint, theme scan, frontend tests and build on every pull request; a
maintainer merges it when CI is green and the change behaves as described.

## Development setup

You need Node.js 24 or newer, Docker
and Git.

```bash
cp .env.dev.example .env
docker compose -f docker-compose.dev.yml up -d   # PostgreSQL, Redis, MinIO
npm install
npm run dev
```

The interface is at <http://localhost:4871>, the API at
<http://localhost:4870>.

## Checks

```bash
npm run typecheck
npm run lint
npm run check:theme-r5
npm run build
npx vitest run path/to/changed.test.ts
```

Most server tests need the development PostgreSQL and Redis to be running.
The full suite (`npm test`) takes about ten minutes; run at least the tests
next to the code you changed. `node scripts/test-gate/vitest-gate.mjs web/ shared/`
runs the frontend and pure tests that CI runs; it needs no services and
reports only failures that are not in `scripts/test-gate/vitest-baseline.txt`.

## Layout

- `server/` — Fastify REST API, authentication and access, content storage
  in Postgres and the asset store, import and export, MCP, collaborative
  editing, the assistant.
- `web/` — TypeScript + Effect v4 web app (TEA shell + thin UI views over
  framework-free editor/table/board/offline engines; legacy React islands
  being retired).
- `shared/` — contracts, codecs and pure rules shared by both sides.
- `db/migrations/` — forward-only migrations, applied at startup.
- `e2e/`, `tla/`, `quint/`, `authz/` — end-to-end gates and the formal models
  with their mutants and source-binding guards.

## Rules that are easy to break

- Postgres is the source of truth for text: page bodies, versions,
  properties and collaborative snapshots. The asset store (local disk or S3)
  holds binary page versions and attachments. Redis holds transient state
  only.
- `ydoc_state` is the collaborative snapshot, not a cache. Never delete it to
  reset something.
- Page access narrows space access and is not inherited by child pages. Every
  surface (tree, search, MCP, export, collaboration) must filter what the
  user may not see.
- MCP accepts tokens (personal access, OAuth, allowed Entra apps, assistant
  run grants), never a session cookie. Administrative and access operations
  stay cookie-only.
- New domain logic, codecs and engines are framework-free TypeScript and
  Effect modules; views stay thin over the theme tokens. Do not add new
  React UI. The UI kits are internal, not a public API.
- Migrations are forward-only: a fix is a new numbered file.

## Pull requests

- One topic per pull request.
- Add or update a test for changed behavior.
- Describe what changed for the user, not only what changed in the code.
- Use neutral examples in code and tests (`example.com`, invented names) — no
  real addresses, people or company data.

By contributing you agree that your contribution is licensed under the
[MIT License](LICENSE).
