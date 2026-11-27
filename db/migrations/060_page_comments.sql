-- Page comment threads (ADR 0017, layer 1).
--
-- A thread belongs to a PAGE and to a text range of it. The range is stored as
-- two Yjs relative positions (JSON, as Y.relativePositionToJSON writes them) and
-- the quoted text; nothing goes into the Markdown. The client resolves the
-- positions against the page's Y.Doc: a range that no longer resolves, or
-- resolves to empty text, is "detached" and the thread shows its quote.
--
-- page_id references page_content(page_id). A trashed page keeps its content row
-- (deleted = true) and loses its pages_index row, so its threads stay and the
-- comment API finds no page. A restore gives the page a NEW id: the trash code moves
-- the threads to the new content row before it deletes the old one
-- (server/trash/restoreRows.ts). Purging a trash item deletes the content rows and
-- the foreign key deletes the threads with them. A comment write locks the live
-- content row FOR SHARE (server/comments/store.ts), so it cannot race either.
--
-- Author columns reference users(id) and the user row is never deleted (ADR 0012:
-- removal keeps a "Former member" row), so a removed user's comments stay.
CREATE TABLE IF NOT EXISTS page_comment_threads (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id      text NOT NULL REFERENCES page_content(page_id) ON DELETE CASCADE,
  anchor_start jsonb NOT NULL,
  anchor_end   jsonb NOT NULL,
  quote        text NOT NULL,
  created_by   uuid NOT NULL REFERENCES users(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz,
  resolved_by  uuid REFERENCES users(id),
  -- Set when a page administrator deletes another author's first comment, or the last live comment goes.
  deleted_at   timestamptz,
  CHECK ((resolved_at IS NULL) = (resolved_by IS NULL))
);

CREATE INDEX IF NOT EXISTS page_comment_threads_page_idx ON page_comment_threads (page_id, created_at);

CREATE TABLE IF NOT EXISTS page_comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Order of writing. The first comment of a thread is the one with the lowest seq.
  seq        bigint GENERATED ALWAYS AS IDENTITY,
  thread_id  uuid NOT NULL REFERENCES page_comment_threads(id) ON DELETE CASCADE,
  author_id  uuid NOT NULL REFERENCES users(id),
  -- Markdown source. Emptied when the comment is deleted.
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at  timestamptz,
  deleted    boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS page_comments_thread_idx ON page_comments (thread_id, seq);

-- Notifications about comments. A comment notification has a comment and no
-- access request; an access notification is the other way round.
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check
  CHECK (kind IN ('access_request', 'access_decision', 'comment_reply', 'comment_mention'));

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS comment_id uuid REFERENCES page_comments(id) ON DELETE CASCADE;

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_reference_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_reference_check
  CHECK (
    (kind IN ('access_request', 'access_decision') AND access_request_id IS NOT NULL AND comment_id IS NULL)
    OR (kind IN ('comment_reply', 'comment_mention') AND comment_id IS NOT NULL AND access_request_id IS NULL)
  );
