# ADR 0031: Task due reminders in chat

Status: accepted, 2026-11-04. Topic: [[effect-folio-teams]].

## Context

Tasks are pages with properties (ADR 0018): `state`, `due` and `person`
properties. Folio notifies on assignment but never on a due date. The agent
service (agent-hub, ADR 0030) can post in a person's Teams personal chat. The
React UI is frozen until the Foldkit port ends, so Folio's own feed cannot
gain a new kind now.

## Options

1. Folio finds due tasks and pushes signed events to the agent service, which
   posts them in chat.
2. The agent service polls Folio with each linked person's token.
3. Folio adds a `task_due` notification to its own feed.

## Choice

Option 1 (operator decisions 2026-11-03 and 2026-11-04):

- Remind once, at 09:00 on the due date in the instance time zone
  (`TASK_REMINDER_TIME_ZONE`, default `Europe/Helsinki`). An overdue task gets
  no further reminder.
- A task is finished when its `state` is in `TASK_DONE_STATES`
  (case-insensitive, comma-separated, default `Done,Closed,Cancelled`).
- Delivery is at least once: a rare duplicate is accepted, a lost reminder is
  not.
- Only people the agent service can reach in a personal chat get a reminder;
  the service answers `no_chat` for the others.
- Folio's feed does not change (option 3 waits for the freeze to end).

## Consequences

- Design: [docs/design/task-reminders.md](../design/task-reminders.md).
- A new outbox table and a scanner job in Folio; the order of their steps
  across replicas and the agent service is modeled in TLA+ first.
- Events are signed with the run grant key (ADR 0030) under a distinct type,
  so a run grant cannot be replayed as an event and the reverse.
