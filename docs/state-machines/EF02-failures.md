# EF02: Task reminder outbox, leases and remote delivery

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- A claimant pauses beyond its lease, then posts after another claimant.
- A successful post loses its response and a retry creates another remote message.
- Old claimant settlement overwrites a new claim or terminal status.
- Access changes between recheck and send; define the authorization instant.
- Midnight passes during recheck, delivery, or retry bookkeeping.
- Shutdown returns while scanner or delivery can still call the remote service.
- The remote service does not atomically deduplicate the stable event ID.

## Proposed state owner

- Pure unit: `server/taskReminders/lifecycle.pure.ts`.
- Keep pending and terminal row states separate from claim ownership. Return settlement, retry, or expiry intents using claim, due-day, attempts, and response inputs. Join scheduled scanner and worker tasks on stop. Remote stable-ID deduplication stays an explicit external requirement.

## States

- Absent.
- Pending and due.
- Pending with active lease.
- Reclaimed pending.
- Delivered.
- No chat.
- Dropped.
- Expired.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/taskReminders/delivery.ts`.
- `server/taskReminders/scanner.ts`.
- `server/taskReminders/schedule.ts`.
- `server/taskReminders/worker.ts`.


## Parked decision

- Recommend a joined scheduler stop and an explicit claim lifecycle. Remote exactly-once delivery still requires a checked stable-ID deduplication contract in the agent service. This repository cannot establish that external guarantee. Do not replace the SQL fences with a client-only reducer.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
