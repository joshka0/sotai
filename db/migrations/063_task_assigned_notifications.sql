-- Task assignment notifications (ADR 0018, layer 1).
--
-- A `task_assigned` notice says: this user was added to a `person` property of
-- this page. It references the page content row (as page comments do, ADR 0017),
-- so a purged page takes its notices with it; a trashed page keeps its content
-- row and loses its pages_index row, and the feed hides the notice meanwhile
-- (server/notifications/store.ts). A restore gives the page a NEW id: the trash
-- code moves the notices to the new content row before it deletes the old one
-- (server/trash/restoreRows.ts).
--
-- assigned_by is the user who saved the change, or NULL for a save without a
-- user (a collab room flush). It references users(id) and the user row is never
-- deleted (ADR 0012), so a removed user stays visible as "Former member".
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS task_page_id text REFERENCES page_content(page_id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS assigned_by uuid REFERENCES users(id);

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check
  CHECK (kind IN ('access_request', 'access_decision', 'comment_reply', 'comment_mention', 'task_assigned'));

-- Each kind has exactly its own reference. Only a task notice may have assigned_by.
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_reference_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_reference_check
  CHECK (
    (kind IN ('access_request', 'access_decision')
      AND access_request_id IS NOT NULL AND comment_id IS NULL AND task_page_id IS NULL AND assigned_by IS NULL)
    OR (kind IN ('comment_reply', 'comment_mention')
      AND comment_id IS NOT NULL AND access_request_id IS NULL AND task_page_id IS NULL AND assigned_by IS NULL)
    OR (kind = 'task_assigned'
      AND task_page_id IS NOT NULL AND access_request_id IS NULL AND comment_id IS NULL)
  );

CREATE INDEX IF NOT EXISTS notifications_task_page_idx ON notifications (task_page_id) WHERE task_page_id IS NOT NULL;
