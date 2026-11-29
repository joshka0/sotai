# 0014: Fence personal-data writes against user removal

Date: 2026-10-26. Status: accepted. Topic: `effect-folio-user-lifecycle`.

## Context

ADR 0012 retains the user row when a user is removed. An authenticated
request can still be writing personal data when removal commits. A foreign
key to the retained row does not prevent that late write. A live assistant
run can also continue to emit text and store messages after sessions end.

Authorization transactions use one process-wide queue. Taking a user lock
before entering that queue can deadlock with removal inside the queue.

## Options

1. Delete current rows without coordinating writers. This permits late writes.
2. Serialize all personal writes through the authorization queue. This blocks unrelated users and still needs run cancellation.
3. Lock each user's row in the write transaction. This orders writes against removal without adding a global queue.

## Choice

The operator chose option 3, a TLA+ model, and independent race tests.

- Removal takes `FOR UPDATE` on the target user before it changes any data.
- Each personal-data write takes `SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE`.
- The lock and write share one transaction. If no user row matches, the operation returns 401 and writes nothing.
- The fence covers inserts, updates, upserts and increments. Deletes and atomic consumes need no fence because they only erase rows.
- A fence on a delete the user starts is allowed, because it only refuses an already disabled user who has no session.
- Updates that only clear values are also erasure-only. The two space-reference cleanup statements remain unfenced.
- A writer inside the authorization queue takes the user lock after it enters the queue.
- A writer outside that queue never enters the queue while it holds the user lock.
- After removal commits, it cancels the target's live assistant runs. Run messages use the same write fence.
- Unqueued writes by other users do not wait for removal. Queued writes may wait for the authorization queue.

## Consequences

A personal write either commits before removal, or waits and refuses the
disabled user. Removal deletes a preceding write in its own transaction.
The same rule also prevents new personal data for disabled users.

The model covers lock order and progress. Its source binding must identify
every personal-data writer. The HTTP gate checks real writers, assistant
cancellation, and writes by another user. Neither check replaces the other.

The verification skill binds the model to the implemented writers. The model
and its mutants are independently authored and unchanged by the implementer.

## Amendment 1, 2026-10-27: content-free terminal status of an assistant run

Status: accepted by the operator; the TLA+ fence model checks it before the
code changes.

Context: the fence refused the terminal update of a run whose owner was
disabled or removed during the run. The `ai_runs` row stayed `running`, and
restart recovery skipped it for the same reason.

Choice: the fence admits exactly one terminal update per run on `ai_runs`
after its owner is disabled or removed. That update may set only the status,
its timestamps and a failure category. It writes no text, no message, no
tool result and no other personal data. Every other write of that user stays
refused. Restart recovery may make the same terminal update.

Consequences: a removed user's run always ends. The fence model gains a
terminal-status step and keeps its existing properties.
