-- ADR 0025: page index consistency. Forward-only.
--
-- page_content.indexed_rev   the rev whose content the index holds (R1). A page
--                            is dirty while indexed_rev < rev (or one of its
--                            link rows is stale, R3). 0 for every page here:
--                            the sweeper indexes every page once.
-- index_attempts, index_retry_at, index_failed_rev
--                            the retry state of the sweeper (R4,
--                            docs/adr/0026-page-index-runtime.md). A claim sets
--                            index_retry_at to the lease end.
-- space_index_gen            one generation per space slug (R3). No foreign
--                            key and never deleted: a re-created space gets a
--                            higher generation. A space with no row has 0.
-- page_links.resolved_space, resolved_gen
--                            the space a link resolved against and its
--                            generation then. The row is stale when the
--                            generation has moved on.
-- page_links.fragment_resolved is dropped: fragment checks are read (R2).
-- page_content.ydoc_ahead    the stored Yjs snapshot holds room edits the body
--                            lacks: shutdown stored a room it could not save.
--                            The next room seeding saves the room; a write that
--                            stores a snapshot with its body clears the flag.

ALTER TABLE page_content
  ADD COLUMN indexed_rev bigint NOT NULL DEFAULT 0,
  ADD COLUMN index_attempts int NOT NULL DEFAULT 0,
  ADD COLUMN index_retry_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN index_failed_rev bigint,
  ADD COLUMN ydoc_ahead boolean NOT NULL DEFAULT false;
CREATE INDEX page_content_unindexed_idx ON page_content (index_retry_at, page_id) WHERE indexed_rev < rev;

CREATE TABLE space_index_gen (
  space_slug text PRIMARY KEY,
  gen bigint NOT NULL
);
INSERT INTO space_index_gen (space_slug, gen) SELECT slug, 1 FROM spaces;

ALTER TABLE page_links
  ADD COLUMN resolved_space text,
  ADD COLUMN resolved_gen bigint NOT NULL DEFAULT 0,
  DROP COLUMN fragment_resolved;
CREATE INDEX page_links_resolved_idx ON page_links (resolved_space, resolved_gen);
