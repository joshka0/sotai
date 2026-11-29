# EF15: Editor pending attachment insertion and cancellation

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- A deleted attachment placeholder accepts a late result.
- An upload completion from a retired session inserts into another session.
- Two retries of one item let an old request clear the current request owner.
- Reverse response order reverses user selection order.
- A document change moves or deletes the insertion anchor incorrectly.
- A detached or read-only view accepts insertion.
- Cancellation drops the item but retains bytes or active network work.

## Proposed state owner

- Pure unit: `web/src/editor/attachmentLifecycle.pure.ts`.
- Carry item ID, request generation, session generation, anchor state, and current request ownership. Apply results only for the current request and live editable view. Keep CodeMirror position mapping and HTTP in the shell.

## States

- Selected with local bytes.
- Uploading.
- Failed.
- Offline awaiting retry.
- Cancelled by deletion or destroy.
- Server response held in selection order.
- Inserted.
- Late result ignored.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `web/src/editor/attachments.ts`.


## Parked decision

- Recommend adding request-generation ownership to the attachment controller. First reproduce concurrent Retry against the real CodeMirror state and session retirement. A hand-built status reducer cannot establish anchor mapping, DOM lifetime, or selection order.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
