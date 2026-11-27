# EF06: Session resource retirement, retention and retry

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- Observer timeout admits another identity before release actually completes.
- Retry starts a second release while the original work still runs.
- Stalled widget unmount is mistaken for completed cleanup.
- A storage failure outranks an unretained volatile copy incorrectly.
- Discard is offered without explicit retention and user choice.
- A stale release callback deletes a newer generation client.
- Retry after failed work never retries failed persistence owners.

## Proposed state owner

- Pure unit: `web/src/app/fk/session/release.pure.ts`.
- Use running, failed, and released work states and a separate observing/pending observer state. Timeout changes the observer only. Track retention and generation ownership before admitting another session.

## States

- Reserved island.
- Attached.
- Detaching in microtask.
- Retired synchronously.
- Release running.
- Observer timed out while release continues.
- Release failed with retained work.
- Retrying.
- Released.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `tla/session-teardown/RetirementProgress.tla`.
- `web/src/app/fk/session/resources.ts`.


## Parked decision

- Recommend preserving observer timeout as pending, separate from resource release. A never-settling widget needs an approved retention/reload policy; cancelling a waiter cannot free that widget. Do not introduce an early-release transition.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
