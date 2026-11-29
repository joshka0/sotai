-- ADR 0007, layer 1 (coordinator amendment 2026-10-22): the Yjs snapshot moves
-- from its own table into `page_content.ydoc`. One row then holds the body, the
-- snapshot and the rev, so rules 1 to 3 need one lock and failure B4 checks one
-- row. The `ydoc_state` table goes.
--
-- A page whose snapshot must survive but whose content row does not exist yet
-- gets one here with an empty body and `rev = 0`. The one-time import then fills
-- the body from the file and bumps `rev` to 1; `rev = 0` is never a real commit
-- (the import and every writer start at 1).
ALTER TABLE page_content ADD COLUMN IF NOT EXISTS ydoc bytea;

INSERT INTO page_content (page_id, space_slug, path, body, rev, deleted, ydoc)
SELECT p.id, p.space_slug, p.path, '', 0, false, y.snapshot
FROM ydoc_state y
JOIN pages_index p ON p.id = y.page_id
WHERE NOT EXISTS (SELECT 1 FROM page_content c WHERE c.page_id = p.id);

UPDATE page_content c SET ydoc = y.snapshot
FROM ydoc_state y
WHERE y.page_id = c.page_id AND c.ydoc IS NULL;

DROP TABLE IF EXISTS ydoc_state;
