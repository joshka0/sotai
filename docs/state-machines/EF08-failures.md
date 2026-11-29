# EF08: Durable index dirtiness, leases and bounded attempts

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- An expired claimant records failure over a new token.
- An old revision parse failure poisons the new content revision.
- Publication commits derived data from a stale revision or path.
- A deadline expires during COMMIT and a client returns with an open transaction.
- A late pool acquisition leaks after abort.
- The third parse failure does not suppress its revision.
- A new content write fails to reset parse-failure suppression.

## Proposed state owner

- Pure unit: `server/indexV2/lifecycle.pure.ts`.
- Carry content revision, claim token, attempts, parse-failed revision, and run state. A pure transition selects retry or publish intents; SQL rechecks revision, location, and token under its existing locks.

## States

- Clean.
- Dirty.
- Claimed with lease.
- Deriving outside transaction.
- Compare-and-set commit.
- Retry due.
- Failed for this revision.
- New revision clears failure.
- Run aborted/destroyed.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/indexV2/dirty.ts`.
- `server/indexV2/indexPage.ts`.
- `server/indexV2/indexRun.ts`.
- `server/indexV2/sweeper.ts`.


## Parked decision

- Recommend keeping the existing claim-token and revision SQL guards. A source-bound port of the current page-index model is required before changing deadline and client-destruction ownership. No concrete product failure was reproduced.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
