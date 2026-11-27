/**
 * Tags of a space (Obsidian brief, wave 3): the pages that carry a tag, and the
 * space-wide rename `#from` -> `#to`.
 *
 * LISTING (GET /api/spaces/:space/tags/:tag/pages): `page_tags` rows of the tag
 * and of its children (`a` also lists `a/b`), filtered in SQL by accessSql.ts
 * like every list-shaped read, so a page the caller may not read is never
 * listed or counted; `_templates/` are left out (the tag list does the same).
 *
 * RENAME (POST /api/spaces/:space/tags/rename). Every page that carries
 * `from` (or a child `from/…`) in the page index is looked at — a data table's
 * or form's own `tags:` and a board's / file's sidecar (`.sotai/<path>.props.yaml`)
 * too, since 15.10.2026, and in the same commit; in a document the tag is
 * rewritten in two places and nowhere else:
 *  - the BODY: each `#from…` token the page parser indexes as a tag (the same
 *    text nodes of the same mdast, the same boundary rule — after whitespace or
 *    at a line start, never in code, links, HTML or after a backslash), replaced
 *    in place at its source offsets. Everything outside the tokens stays as it
 *    is: the case of the rest of a hierarchical tag (`#Work/Alpha` -> `#to/Alpha`),
 *    a trailing slash, the surrounding text. Written through collab.editDocBody
 *    (live-room aware, like every other body edit) and flushed to disk.
 *  - the FRONT MATTER `tags:` / `labels:`: only the entry that holds the tag
 *    changes, in place under its own key and in its own style (flow list, block
 *    list with its comments, or a comma/space separated string); every other
 *    line of the block is untouched. `labels:` (a synonym of `tags:`) is never
 *    moved into `tags:` or removed.
 *    The edited block is parsed back and must equal "the original data with the
 *    tag renamed" or the page's front matter is left as it was.
 *    This is deliberately not frontmatter.ts writeFrontmatterKeys: that writer
 *    re-renders a changed key as a block list and, when its own line edit cannot
 *    be verified, re-serializes the whole block (comments lost). A rename keeps
 *    the entry's style and otherwise leaves the front matter alone.
 * The whole rename is ONE commit, `docs: rename tag #from -> #to`, of exactly the
 * changed files (git.commitPaths — other people's unsaved edits are not swept
 * in), under the space lock; the index of each changed page is rebuilt.
 *
 * Who is touched: pages the caller can edit (effective page role, page access
 * included). A page they can open but not edit is skipped and counted in
 * `pagesSkipped`. A page that page access hides from them, and `.agent/**` pages
 * for a non-admin, are never touched and never counted (they do not exist for
 * that caller, and a count would tell them how many there are).
 */
export { TAG_PAGES_DEFAULT_LIMIT, TAG_PAGES_MAX_LIMIT, clampTagPagesLimit, clampTagPagesOffset, listTagPages } from './tags/list.js';

export { findBodyTagTokens, renameTagInBody, type BodyTagToken } from './tags/body.js';

export { renameTagInFrontmatter } from './tags/frontmatter.js';

export { normalizeRenameTags, renameTag, type RenameTagOptions } from './tags/rename.js';
