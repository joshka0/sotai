-- ADR 0007, layer 1 (amendment 2026-10-22): the body of a text page moves from
-- its file into Postgres. The file becomes a mirror, written after the commit
-- for the callers that have not moved yet; layer 3 removes it.
--
-- page_content: one row per text page (doc, board, table, form, canvas, base).
--   body is the whole file text, frontmatter included (protocol rule 19).
--   rev increments on every commit — a body write, a move, a rename, a delete
--   or a restore (rule 3). deleted is the trash flag; a delete keeps the row
--   and its body (rule 18). path/space_slug/trash_path are the page's file
--   location, so the mirror reads its target from this row alone (rule 9).
--   No foreign key to pages_index: a delete removes the index row while the
--   content row must stay for a restore from trash.
CREATE TABLE IF NOT EXISTS page_content (
  page_id    text PRIMARY KEY,
  space_slug text NOT NULL,
  path       text NOT NULL,
  body       text NOT NULL,
  rev        bigint NOT NULL DEFAULT 0,
  deleted    boolean NOT NULL DEFAULT false,
  trash_path text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS page_content_space_idx ON page_content (space_slug);

-- page_versions: the append-only history (ADR 0007). One row per (page, rev);
-- the unique constraint is what keeps a timer version and an explicit version
-- of the same commit from doubling (failure V4).
CREATE TABLE IF NOT EXISTS page_versions (
  id         bigserial PRIMARY KEY,
  page_id    text NOT NULL,
  rev        bigint NOT NULL,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, rev)
);
CREATE INDEX IF NOT EXISTS page_versions_page_idx ON page_versions (page_id, rev DESC);
