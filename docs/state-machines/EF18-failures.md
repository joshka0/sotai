# EF18: Process shutdown, drain budget and unsaved-room recovery

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- Two shutdown signals start competing cleanup runs.
- A response close is treated as completion of detached work.
- A stalled room snapshot consumes the process deadline.
- Room retries start after room saves stop.
- A newly acquired client survives forced pool closure.
- A pool or telemetry wait receives another full exit budget.
- Exit claims saved content despite a snapshot error or timeout.

## Proposed state owner

- Pure unit: `server/shutdownLifecycle.pure.ts`.
- Use serving, draining, retaining, closing, and exited phases. Carry one absolute exit deadline. Track each background owner separately from HTTP responses. Snapshot outcome remains saved, failed, or unknown.

## States

- Serving.
- Shutdown entered.
- Admission stopped.
- Request/socket/room drain.
- Budget exceeded.
- Unsaved room snapshots attempted.
- Room writes stopped.
- Clients destroyed.
- Pool/telemetry closing.
- Exit.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/content/roomSnapshot.ts`.
- `server/db/redis.ts`.
- `server/shutdown.ts`.


## Parked decision

- Recommend one absolute exit deadline and joined background owners. Coordinate reminder stop ownership with EF02. The operational choice when snapshots exceed the exit deadline must stay explicit; a shutdown enum cannot promise unsaved data survived.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
