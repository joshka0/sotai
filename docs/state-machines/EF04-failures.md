# EF04: Room save ownership and last-disconnect close

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- An edit during persistence loses the dirty generation.
- A failed explicit save reports success.
- Rollback consumes a generation as committed.
- Closing removes a replacement room registration.
- Reconnect during close creates another owner or drops the existing document.
- Persistent failure retires the only unsaved room.
- A read-only close creates a version.

## Proposed state owner

- Pure unit: `server/content/roomSave.pure.ts`.
- Use clean, dirty, saving, retrying, closing, and stopped phases with update and save generations. Keep registration identity separate from save completion. Emit persist, retry, and unregister intents; execute them in roomSaveOwner.ts.

## States

- Served clean.
- Dirty with debounce.
- Saving.
- Explicit version queued.
- Retry pending.
- Closing but still served.
- Reconnected during close.
- Unregistered.
- Shutdown stopped.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/content/debouncedWriter.ts`.
- `server/content/roomSaveOwner.ts`.


## Parked decision

- Recommend preserving the current serialized save owner and identity-checked unregister. No failing sequence was reproduced. A reducer split would change a working module boundary across commit callbacks and room registries; obtain approval for that rewrite and preserve the existing page-write model.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
