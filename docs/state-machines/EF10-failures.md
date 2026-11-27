# EF10: Assistant run quiescence, terminal persistence and replay

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- Terminal status is visible before storage but falsely means settled.
- Provider return leaves late tool callbacks admitted.
- Run settlement precedes already-started writes.
- Terminal UPDATE matches no running row but emits completion.
- Terminal timeout leaves a run permanently registered.
- Owner removal emits retained private content.
- Reconnect event order or sequence diverges from persisted terminal state.

## Proposed state owner

- Pure unit: `server/assistant/runLifecycle.pure.ts`.
- Use executing, quiescing, terminal-pending, stored, storage-failed, and settled phases. Carry outstanding writes and owner lifetime. Persist status and emitted terminal events have distinct transitions.

## States

- Registered running.
- Provider executing.
- Aborted and writes draining.
- Quiesced.
- Terminal save pending.
- Confirmed terminal.
- Terminal storage failed.
- Retained for replay.
- Evicted.
- Restart-recovered error.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/assistant/runState.ts`.
- `server/assistant/runStore.ts`.
- `server/assistant/runTerminal.ts`.
- `server/assistant/runs.ts`.


## Parked decision

- Recommend one run lifecycle with separate provider, writes, terminal-storage, and emitted-event states. Decide how partial message insertion followed by terminal-row failure appears on replay before changing the current persistence boundary.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
