# Phase 0 Quint references

Checked on 2026-11-08. These references precede the gate code.

- [Quint model checkers](https://quint.sh/docs/model-checkers): `quint verify --backend tlc` checks finite state spaces exhaustively.
- [Quint CLI](https://github.com/quint-co/quint/blob/main/docs/content/docs/quint.md): `--tlc-config` sets heap and worker limits.
- [Quint Connect](https://www.npmjs.com/package/@firfi/quint-connect): `run` generates ITF traces and dispatches named actions through `defineDriver`.
- Quint Connect compares states only when the caller supplies `stateCheck`. Action dispatch alone proves no state correspondence.
- [Temporal failure detection](https://docs.temporal.io/evaluate/features/timeouts-and-retries): activity completion and heartbeat timeout are separate server events.
- [Temporal activity execution](https://docs.temporal.io/activity-execution): a timeout does not prove the child process stopped.
- [Temporal TypeScript timeouts](https://docs.temporal.io/develop/typescript/activities/timeouts): heartbeats deliver cancellation and detect a lost worker.

Exa found the package API and official documentation. Perplexity answered one cited question about action boundaries and timeout ordering.
The answer is research input. The official documentation and installed source determine the gate API.

## Binding limit

`src/workflows.ts` exports `runChange`. `src/activities.ts` exports `runSuites`.
The activity keeps checkout, discovery, process, log, and result steps private.
A driver must observe real execution boundaries. A second implementation of those steps is not a binding.
No source matching or option-text check can replace execution through the real functions.

## Installed packages

Quint is pinned to 0.33.1. Quint Connect is pinned to 2.1.0.
The installed `dist/simple.d.ts` defines asynchronous action handlers and optional state comparison.
The driver supplies `stateCheck`; action dispatch alone is not sufficient.
The installed `dist/simple.js` wraps those handlers and replays generated ITF files.
Reuse of a populated trace directory can replay stale files. The gate uses a fresh directory for every trace set.
The package requires Node 22 or later. Gate execution uses `/usr/bin/node` 24 on Linux.
The plain API imports Effect internally. The gate adds no Effect product dependency or Effect API code.
