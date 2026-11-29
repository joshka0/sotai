# EF17: Shared page timer and lazy expiry

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- A paused timer contains both an end moment and remaining time.
- Read and sweep disagree at the linger or paused-TTL boundary.
- Add to an expired timer restarts using the old end moment.
- No-op pause/resume/reset increments revision or emits a frame.
- Wall clock rollback reduces updatedAt or revision.
- Out-of-order client frames replace a newer timer.
- Process restart persistence is accidentally added to transient state.

## Proposed state owner

- Pure unit: `server/pageTimer.pure.ts`.
- Use absent, running-with-end, paused-with-remaining, and finished states. Derive expiry from now input. Return state/change/revision intents; retain map, clock, HTTP errors, and sweep scheduling in pageTimer.ts.

## States

- Absent.
- Running.
- Paused.
- Finished but lingering.
- Expired/removed.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/pageTimer.ts`.
- `server/pageTimerRoutes.ts`.

## Parked

- Use Bend for this synchronous single-process decision. No Bend model or proof was authored.
- Keep the current API. The pure-unit split needs its capability gate and independent Bend formalization.


## Parked decision

- Recommend the pure timer transition split described above. The synchronous transition needs Bend, not a concurrency model. No Bend specification, proof, or native differential gate was authored in this lane; do not present the design as proven.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
