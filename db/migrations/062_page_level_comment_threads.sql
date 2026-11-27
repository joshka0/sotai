-- Page-level comment threads (ADR 0021). A thread anchors to a text range,
-- or to the page as a whole: then it has no anchor and no quote. The three
-- columns are all set or all null.
ALTER TABLE page_comment_threads
  ALTER COLUMN anchor_start DROP NOT NULL,
  ALTER COLUMN anchor_end DROP NOT NULL,
  ALTER COLUMN quote DROP NOT NULL;

ALTER TABLE page_comment_threads
  ADD CONSTRAINT page_comment_threads_target_check
  CHECK ((anchor_start IS NULL) = (anchor_end IS NULL) AND (anchor_start IS NULL) = (quote IS NULL));
