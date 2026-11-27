# EF21: Trash, restore identity and durable collaborative snapshot

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- An old room save resurrects a trashed or restored identity.
- Restore loses Yjs tombstones or ydoc_ahead.
- Comments or task notices keep the old page identity.
- A restore collision overwrites another page.
- Rollback leaves policy, content, or references partly restored.
- Purge races restore and deletes the new identity.
- A row purge is reported as garbage collection of blob bytes.

## Proposed state owner

- Pure unit: `server/trash/restoreLifecycle.pure.ts`.
- Use live, trashed, restore-locked, restored-under-new-ID, and purged phases. Carry old/new identity and snapshot markers. Keep row locks, policy writes, reference moves, and old-row deletion in one transaction.

## States

- Live.
- Tombstoned with trash payload.
- Restoring into collision-free path.
- Restored under new identity.
- Purged.
- Retention-expired awaiting lazy purge.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/content/pageContent.ts`.
- `server/trash/restoreRows.ts`.
- `server/trash/restoreText.ts`.
- `server/trash/service.ts`.
- `server/trash/storeRows.ts`.


## Parked decision

- Recommend keeping restore policy, content, references, and identity deletion in the existing transaction. A reducer must preserve database locks and authorization identity allocation. No late-room-save resurrection was reproduced, so do not replace those boundaries based on the audit alone.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
