# EF12: Principal removal, credential revocation and live access

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- Removal races a personal writer and private rows survive.
- Token revocation leaves an active socket authorized.
- Cleanup runs before removal transaction commits or after rollback.
- An independent disable cause is erased by enable.
- Admin-only read becomes available to an agent token.
- A late assistant callback recreates removed private data.
- Last active administrator removal succeeds.

## Proposed state owner

- Pure unit: `server/authorization/removalLifecycle.pure.ts`.
- Keep active, removing-under-lock, committed, and cleaning states. Personal writers retain the shared enabled-user lock; removal retains the exclusive lock. Cleanup effects begin only after commit.

## States

- Active with valid credential.
- Credential expired/revoked.
- Locally or sync disabled.
- Removal transaction.
- Data scrubbed and policy committed.
- Cleanup pending.
- Cleanup failed with removal already committed.
- Live sockets closed.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/auth/identity.ts`.
- `server/auth/tokens.ts`.
- `server/authorization/live.ts`.
- `server/authorization/removeUser.ts`.
- `tla/user-removal-fence/UserRemovalFence.tla`.


## Parked decision

- Recommend preserving shared writer locks and exclusive removal locks. The expected-principal integration is active on another branch. Do not build a parallel removal-state interface against a contract that is being replaced there.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
