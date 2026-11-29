import type { PageKind, PageStatus } from './pageModel.js';

// ---------- Index v2 (Obsidian brief, wave 1b), 14.10.2026; ADR 0025 ----------
// One mdast parse per page feeds derived tables: headings, ^block ids, tags (body
// `#tag` and front matter `tags:`/`labels:`), the whole front matter as jsonb, and
// typed links (md | wikilink | embed | image | html | reference) with fragment and
// position. The page's index writer resolves its own links; a structural change
// moves its space's generation on, and links resolved against an older one are
// resolved again. Fragment checks are read, never stored. Every read goes through
// the ACL fragment of search. Table names: docs/spec.md §"Index v2".
// Wikilink resolution (donor §2.7): explicit extension as written, else `.md`;
// path from the source folder → path from the space root → unique basename
// (nearest folder wins) → unresolved; `#heading` by heading slug, `#^id` by block.

export type LinkSyntax = 'md' | 'wikilink' | 'embed' | 'image' | 'html' | 'reference';

export type LinkKind = 'page' | 'asset' | 'external' | 'unresolved';

export type LinkFragmentKind = 'heading' | 'block';

export interface PageHeading {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
  /** Same slug the web outline uses (web/src/markdown/headingIds.ts rules) — the target of `#heading` links. */
  slug: string;
  line: number;
}

export interface PageBlockRef {
  /** The id after `^`, as written (no `^`). */
  blockId: string;
  line: number;
}

export interface PageTagRef {
  /** Normalized: lowercase, no leading `#`, hierarchy kept (`a/b`). */
  tag: string;
  source: 'body' | 'frontmatter';
  line: number | null;
}

export interface PageLinkRef {
  /** The target as written in the page (no `#fragment`, no `|alias`), e.g. `Note`, `folder/img.png` — what the reading view looks a wikilink up by. */
  linkPath: string;
  targetPath: string;
  targetPageId: string | null;
  syntax: LinkSyntax;
  kind: LinkKind;
  fragment: string | null;
  fragmentKind: LinkFragmentKind | null;
  /** null when there is no fragment or the target is not a page. */
  fragmentResolved: boolean | null;
  displayText: string | null;
  line: number;
  /** The source line, trimmed, ≤ 300 chars — the "context" of a backlink. */
  context: string;
}

/** GET /api/pages/:id/meta — viewer+ on the page; `.agent` pages admins only (requirePageRole). */
export interface PageMetadata {
  id: string;
  space: string;
  path: string;
  title: string;
  headings: PageHeading[];
  blocks: PageBlockRef[];
  tags: PageTagRef[];
  /** The page's whole front matter (Sotai keys included, foreign keys kept). `{}` when none. */
  properties: Record<string, unknown>;
  links: PageLinkRef[];
  /** Inbound page links the caller may see. */
  backlinkCount: number;
  metaVersion: number;
}

/**
 * GET /api/pages/:id/backlinks — ADDITIVE: every entry keeps today's fields and gains
 * `syntax`, `fragment`, `line`, `context` (one entry per link, so a page linking twice appears twice;
 * clients that want one row per page dedupe by `id`).
 */
export interface BacklinkContext {
  syntax: LinkSyntax;
  fragment: string | null;
  line: number;
  context: string;
}

export interface SpaceTag {
  tag: string;
  /** Distinct pages the caller may see that carry the tag. */
  pages: number;
}

/** GET /api/spaces/:space/tags — viewer+ on the space. */
export interface SpaceTagsResponse {
  tags: SpaceTag[];
}

export interface UnresolvedLink {
  sourceId: string;
  sourcePath: string;
  sourceTitle: string;
  targetPath: string;
  syntax: LinkSyntax;
  fragment: string | null;
  line: number;
  context: string;
}

/** GET /api/spaces/:space/unresolved-links?limit=&offset= — viewer+; only sources the caller may see; sorted by targetPath, then source path. */
export interface UnresolvedLinksResponse {
  links: UnresolvedLink[];
  total: number;
}

export interface OrphanPage {
  id: string;
  path: string;
  title: string;
  updatedAt: string;
}

/** GET /api/spaces/:space/orphans — viewer+; pages with no inbound page link from a visible page, excluding the space index page, `_templates/` and `.agent/`. */
export interface OrphansResponse {
  pages: OrphanPage[];
}
// ---------- Graph view ----------
// GET /api/spaces/:space/graph and GET /api/pages/:id/graph (server/graph.ts), MCP sotai_get_graph. Built from the
// page index with the same SQL ACL as search (accessSql.ts): a node is a page the caller may open; a link to a
// page they may not open is left out altogether — no node, no ghost, no edge, not counted in any degree.
// `_templates/` and folder rows are never nodes.

/** A page kind, or a node that is not a page: a tag, a space file (attachment), an unresolved link target. */
export type GraphNodeKind = PageKind | 'tag' | 'file' | 'unresolved';

export interface GraphNode {
  /** A page id; `tag:<tag>`, `file:<path>`, `ghost:<path>` for the others. */
  id: string;
  title: string;
  kind: GraphNodeKind;
  /** Space-relative path (pages, files, unresolved targets); absent for tags. */
  path?: string;
  /** A page's tags (normalized, as the index stores them). */
  tags?: string[];
  status?: PageStatus;
  /** Number of distinct neighbours in THIS answer (edges both ways, after the ACL and the options). */
  degree: number;
  /** Pages only, ISO timestamp. */
  updatedAt?: string;
  /**
   * Set only on a page of ANOTHER space than the graph's: a page an app link
   * (`/s/<space>/p/<id>`) reaches across spaces, which the caller may open. Its path is in that space.
   */
  space?: string;
  /** That space's name, with `space`. */
  spaceName?: string;
}

/**
 * A link between two nodes, directed source → target; `count` links of the source to it, any syntax. Tag edges: page → tag.
 * `kind: 'tree'` (option `tree`): parent page → child page in the page tree, `count` 1 — not a link.
 */
export interface GraphEdge {
  source: string;
  target: string;
  count: number;
  kind?: 'tree';
}

export interface GraphResponse {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Readable pages in scope before the cap (the space, or the local neighbourhood). */
  totalPages: number;
  /** True when more readable pages exist than `limit`: the most recently changed `limit` are kept. */
  truncated: boolean;
  limit: number;
  /** Local graph: the page in the centre. */
  center?: string;
}

/** Query options of both graph routes (`?tags=1&files=1&unresolved=1&orphans=0`), and of MCP sotai_get_graph. */
export interface GraphOptions {
  /** Tags as nodes (page → tag edges). Default false. */
  tags: boolean;
  /** Space files (attachments) linked from pages as nodes. Default false. */
  files: boolean;
  /** Link targets that do not exist as ghost nodes. Default false. */
  unresolved: boolean;
  /** Keep nodes without any edge. Default true. */
  orphans: boolean;
  /**
   * Parent → child edges of the page tree (`kind: 'tree'`), so a hierarchical space is not a cloud of dots; in the
   * local graph the parent, the children (and, a hop further, the siblings) are neighbours too. Default false in the
   * API and MCP; the web app turns it on unless the reader switched it off.
   */
  tree: boolean;
}

export type GraphDirection = 'both' | 'in' | 'out';

/** Readable pages one graph answer holds at most. */
export const GRAPH_PAGE_LIMIT = 10_000;

/**
 * MCP (read-only, annotated like the other read tools, NOT in MCP_WRITE_TOOL_NAMES):
 *   sotai_get_page_metadata { id } → PageMetadata
 *   sotai_list_unresolved_links { space, limit? } → UnresolvedLinksResponse
 *   sotai_list_orphans { space } → OrphansResponse
 *   sotai_get_backlinks gains the BacklinkContext fields per entry.
 * Same ACL as the REST routes; a space or page the caller cannot see → "space not found" / "page not found".
 */
// ---------- Reading Obsidian markdown (wave 2), 14.10.2026 ----------
// The reading view renders `[[wikilinks]]`, `![[embeds]]`, callouts, `%%comments%%`, `^block-id`s, `#tags` and
// `$math$` from the file as it is (shared/ofm, web/src/markdown); nothing is ever written back. It resolves the
// wikilinks of the page it shows through ONE request, GET /api/pages/:id/meta (PageMetadata.links, matched by
// `linkPath` + `fragment`), and loads an embedded note through:
//
//   GET /api/pages/:id/embed?fragment=<heading slug | ^block-id>&depth=<1..3>      → EmbedPayload
//        viewer+ on the embedded page, exactly like reading it (requirePageRole: 403 for a page the reader may not see,
//        404 for one that does not exist or is `.agent` and the reader is no admin).
//        `fragment` absent: the whole page body; a heading (its slug, or the text as written in `[[Note#Heading]]`):
//        that heading and everything under it up to the next heading of the same or a higher level; `^id`: the block
//        that carries the id (a paragraph, a list item with its children, or the block above an id standing alone).
//        A fragment the page does not have: 404 `fragment not found`. Only documents embed (400 otherwise).
//        `depth` is the nesting level of this embed — the client sends 1 for an embed in the page it shows and adds one
//        for an embed inside an embedded note; above EMBED_MAX_DEPTH (3) the server refuses (400). The client also keeps
//        the chain of page ids it descended through and shows a note instead of embedding a page into itself.
//   GET /api/public/spaces/:slug/pages/:id/embed?fragment=&depth=                  → EmbedPayload (anonymous)
//        the same, for a page of the public set (isPublicPage); anything else: 404 `page not found`.
//   GET /api/public/spaces/:slug/pages/:id/links                                    → { links: PageLinkRef[] }
//        the typed links of a public page, for wikilinks on a public site; a target outside the public set reads as
//        unresolved (no id, no fragment check).
//
// POST /api/pages gains an optional `fileStem`: the exact file name (without `.md`) of a new doc — what "Create page
// “Note”" on an unresolved wikilink sends, so `[[Note]]` resolves to the file it just made. The server refuses stems
// with path separators or characters a link cannot carry, and still makes the name unique.
export const EMBED_MAX_DEPTH = 3;

export interface EmbedPayload {
  id: string;
  space: string;
  /** Path of the embedded page — relative links and images inside `markdown` resolve against its folder. */
  path: string;
  title: string;
  markdown: string;
}

export interface PublicPageLinks {
  links: PageLinkRef[];
}

export const INDEX_META_VERSION = 3;

