# EF19: Invitation claim, revocation and expiry

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- Two claims both succeed after both read available.
- A revoke or expiry between preview and claim is ignored.
- The claimant changes the pinned email.
- Preview accepts equality at expiry while SQL correctly rejects it.
- A claim transaction rolls back but consumes the invitation.
- Claim and revocation lock order deadlocks personal-data removal.
- An exhausted invitation becomes available after replay.

## Proposed state owner

- Pure unit: `server/inviteLifecycle.pure.ts`.
- Derive missing, available, revoked, expired, or accepted from a row and injected now. Preview is advisory. Keep the atomic email/unused/revoked/expiry SQL predicate authoritative at claim time.

## States

- Available.
- Revoked.
- Expired.
- Accepted/exhausted.
- Missing.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/invites.ts`.
- `tla/session-teardown/InviteRefresh.tla`.


## Parked decision

- Recommend an injected clock and a pure invitation-state derivation while keeping SQL authoritative. Preview uses a strict-less-than expiry check; SQL requires strictly-greater-than. Reproduce the exact expiry boundary and agree the public invalid-reason behavior before changing it.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
