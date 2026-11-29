/**
 * The durable dirty condition of a page (ADR 0025 R4; runtime contract,
 * "Predicates"), as SQL over `page_content c`.
 */

/** One of the page's link rows resolved against an older generation of its space (R3). An absent space has no row: generation 0. */
export const STALE_LINK_SQL = `EXISTS (SELECT 1 FROM page_links l JOIN space_index_gen g ON g.space_slug = l.resolved_space
  WHERE l.source_page_id = c.page_id AND l.resolved_gen < g.gen)`;

/** The index does not show the committed content: it is behind the revision or holds a stale link. */
export const INDEX_BEHIND_SQL = `(c.indexed_rev < c.rev OR ${STALE_LINK_SQL})`;

/** Dirty and due: not deleted, not failed at this revision, index behind, retry time reached. */
export const DUE_SQL = `NOT c.deleted AND c.index_failed_rev IS DISTINCT FROM c.rev AND c.index_retry_at <= now() AND ${INDEX_BEHIND_SQL}`;
