# EF07: Offline page creation, remap and engine lifetime

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- Server creation succeeds after cancellation, then retry creates another page.
- Child references remap before parent server identity exists.
- A crash between durable copy and identity remap removes the source record.
- Retirement interrupts navigation or room handoff after server creation.
- An old engine publishes cache state into another session.
- Stopping returns before dirty bookkeeping or handoff work settles.
- A replay of one retry key resolves to different server identities.

## Proposed state owner

- Pure unit: `web/src/app/offline/syncLifecycle.pure.ts`.
- Use pending, creating, response-unknown, copying, remapping, handed-off, and synced phases. Carry stable retry key and local/server identities. Remove the local record only after durable copy and all reference handoffs.

## States

- Pending local page.
- Blocked on local parent.
- Syncing.
- Server-created but handoff pending.
- References remapped.
- Synced and local record removed.
- Failed until manual retry.
- Engine stopping.
- Stop failed.
- Stopped.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `web/src/app/offline/sessionWork.ts`.
- `web/src/app/offline/syncEngine.ts`.


## Parked decision

- Recommend a durable remap cursor keyed by the existing retry key. A full crash-safe remap spans IndexedDB, open rooms, caches, and navigation. Approve its persistence ownership and recovery contract before changing stored records.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
