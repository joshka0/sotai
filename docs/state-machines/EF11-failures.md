# EF11: Assistant runtime switch and tool-write drain

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- An older policy read rolls the cache revision backward.
- A runtime switch admits new work while old provider steps remain active.
- Stop/Off timeout is reported as completed drain.
- A tool COMMIT begins after abort.
- Detached writes settle after registry removal.
- An admission reservation uses a stale policy revision.
- A response wait receives a fresh full budget at each phase.

## Proposed state owner

- Pure unit: `server/assistant/runtimeLifecycle.pure.ts`.
- Keep policy revision monotone. Separate provider quiescence, write drain, terminal persistence, and bounded observer responses. Admit only against the current revision and completed provider barrier.

## States

- Policy unknown.
- Runtime on.
- Policy update adopted.
- Other runtimes aborting.
- Provider drain pending.
- Admission allowed.
- Terminal drain pending.
- Off/change confirmed or bounded failure.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/assistant/runDrain.ts`.
- `server/assistant/runtimePolicy.ts`.
- `server/db/runWrites.ts`.
- `tla/assistant-runtime/ToolWrites.tla`.


## Parked decision

- Recommend retaining monotone policy revisions and the provider-quiescence barrier separately from terminal settlement. Port or extend the existing assistant-runtime model before replacing the current RunWrites COMMIT ownership boundary.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
