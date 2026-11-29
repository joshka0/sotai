-- Task due reminders (docs/adr/0031-task-due-reminders-in-chat.md,
-- docs/design/task-reminders.md): the outbox of reminders that Folio sends to
-- the agent service. One row per (page, user, due date), inserted at most once.
--
-- The row id is the event id: every retry of one reminder carries it.
-- A row leaves `pending` once and never changes status again. `claim_id` names
-- the worker that may send and settle the row; `next_attempt_at` is its claim
-- deadline while claimed, and its retry time after a failed attempt.
--
-- page_id has no foreign key: a trashed page leaves pages_index, and a page
-- restored on the same day must not get a second reminder.
CREATE TABLE task_reminders (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id         text NOT NULL,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  due_date        date NOT NULL,
  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'delivered', 'no_chat', 'dropped', 'expired')),
  attempts        integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  claim_id        uuid,
  created_at      timestamptz NOT NULL DEFAULT now(),
  settled_at      timestamptz,
  UNIQUE (page_id, user_id, due_date),
  CHECK ((status = 'pending') = (settled_at IS NULL))
);

CREATE INDEX task_reminders_due_idx ON task_reminders (next_attempt_at) WHERE status = 'pending';
