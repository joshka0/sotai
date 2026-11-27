import { z } from 'zod';
import type { PageKind, PageStatus } from './pageModel.js';
import type { PropertyType } from './propertyTypes.js';

// ---------- Obsidian brief, wave 3 (14.10.2026) — the orchestrator's contract ----------
// Owner's decisions (14.10.2026): (1) files of a space (assets/, attachments, any
// non-page file under the content root) are indexed AS FILES — a separate table,
// never a page kind, never in the tree or the search — so links and embeds to
// them resolve through the index and missing attachments show up as unresolved;
// (2) property TYPES live in the repository, `.sotai/properties.json`, with
// `.obsidian/types.json` read as the default when Sotai's own file is absent;
// (3) `labels:` stays a read-only synonym of `tags:` — the UI always writes
// `tags:` and the docs recommend only `tags:`; (4) a Sotai key with a value Sotai
// would not write (e.g. `status: deprecated`) is kept as is and shown in the
// properties panel as a "foreign value", never rewritten. The properties panel
// is collapsed by default. Front matter is edited OUTSIDE the collaborative
// body: PUT /api/pages/:id/properties rewrites the front matter block only
// (byte-preserving everything else, like mergeFrontmatter) and commits like a save.

// --- files of a space ---
export interface SpaceFileInfo {
  /** Path relative to the content root, e.g. "assets/diagram.png". */
  path: string;
  size: number;
  updatedAt: string;
  /** Pages (visible to the caller) that link to or embed the file. */
  referencedBy: number;
}

/** GET /api/spaces/:space/files?prefix=&q=&limit=&offset= — viewer+; lists indexed files (dotfiles, .git, .sotai/, pages never). */
export interface SpaceFilesResponse {
  files: SpaceFileInfo[];
  total: number;
}

// --- properties (front matter) and their types: shared/propertyTypes.ts ---

/** GET /api/pages/:id/properties — viewer+ (requirePageRole). */
export interface PagePropertiesResponse {
  /** The whole front matter as parsed (Sotai keys included, foreign keys kept). */
  properties: Record<string, unknown>;
  /** Effective types (space types + inference for keys without a type). */
  types: Record<string, PropertyType>;
  /** Sotai-owned keys (id, order, status, icon, cover) whose current value Sotai would not write itself — shown read-only as "foreign value". */
  foreign: string[];
  /** Keys the editor must not offer for editing (id). */
  readOnly: string[];
  canEdit: boolean;
  /**
   * Optimistic lock token — send it back as the PUT's `etag`. A document: sha1 of its front matter block as it is on
   * disk (delimiters included), null without one. A table / form: sha1 of its own properties (the reserved keys
   * left out, so a schema edit does not invalidate it). A board / PDF / Office page: sha1 of the sidecar file,
   * null without one.
   */
  etag: string | null;
  /** A save committed, but its page index did not finish in time (ADR 0025). */
  indexPending?: true;
  /**
   * Boards, PDFs and Office pages: the sidecar their properties live in, relative to the space's
   * content root (`.sotai/docs/report.pdf.props.yaml`) — present even before the file exists. Absent for documents,
   * tables and forms (their properties are the page file's own front matter).
   */
  sidecar?: string;
  /**
   * Which of Sotai's own keys (`id`, `order`, `status`, `icon`, `cover`) Sotai validates on THIS page — the rest of
   * them are ordinary properties here. A document in a native space: all five. A document in a
   * light-footprint space (an Obsidian vault, a repository with files of its own): all but `status`, which is an
   * ordinary property there (any value, typed like other keys; Sotai's own page status reads `draft` / `published` /
   * `archived` from it and takes anything else as `published`). A table, form, board or file page: none.
   * Absent from an older server: the client then treats `status` as Sotai's key, as before.
   */
  sotaiKeys?: string[];
}

/**
 * PUT /api/pages/:id/properties — editor+ on the page, cookie or write-scope PAT.
 * Replaces the editable properties with `properties` (a key missing from
 * `properties` is removed; `id` can never be changed; Sotai keys keep their
 * validation; an existing `labels:` is never removed or migrated by omission);
 * byte-preserves the body and unknown formatting (same guarantees as
 * mergeFrontmatter). Documents: the file's front matter, the debounced commit
 * like a page save. Tables / forms: their own keys of the block — a reserved
 * key (`columns`, `fields`, …) sent is a 400. Boards / PDFs / Office pages: the
 * sidecar `.sotai/<path>.props.yaml`, created by the first property, deleted
 * with the last, ONE commit of that file (`settings: update|remove …`).
 */
export const updatePagePropertiesBodySchema = z.object({
  properties: z.record(z.string().min(1).max(100), z.unknown()),
  /** Optimistic lock: the file's current etag (sha1 of the front matter block) from GET; mismatch → 409. */
  etag: z.string().nullable().optional(),
});

export type UpdatePagePropertiesBody = z.infer<typeof updatePagePropertiesBodySchema>;

// --- tags ---
/** GET /api/spaces/:space/tags/:tag/pages?limit=&offset= — viewer+; `tag` is the normalized tag (URL-encoded, `/` allowed). */
export interface TagPagesResponse {
  tag: string;
  pages: { id: string; path: string; title: string; updatedAt: string; sources: ('body' | 'frontmatter')[] }[];
  total: number;
}

/**
 * POST /api/spaces/:space/tags/rename — editor+ on the space; rewrites `#from` (and `#from/…` children) in
 * bodies and `from` in `tags:`/`labels:` front matter of every page the caller may edit, ONE commit
 * `docs: rename tag #from -> #to`; pages the caller can open but not edit are skipped and counted; pages they cannot open are neither changed nor counted.
 */
export const renameTagBodySchema = z.object({
  from: z.string().trim().min(1).max(200),
  to: z.string().trim().min(1).max(200).regex(/^[\p{L}\p{N}_\-/]+$/u, 'invalid tag'),
});

export type RenameTagBody = z.infer<typeof renameTagBodySchema>;

export interface RenameTagResult {
  pagesChanged: number;
  pagesSkipped: number;
}

// --- search v2 ---
/**
 * GET /api/search?q=&space=&limit=&offset= — the same route; `q` is parsed by `parseSearchQuery` (shared/searchQuery.ts):
 *   words             → websearch_to_tsquery('simple', unaccent(words)) OR title trigram
 *   "exact phrase"    → phrase search
 *   -word             → exclusion
 *   tag:a/b           → page_tags (hierarchy: tag:a also matches a/b)
 *   kind:doc|table|board|form|pdf|office
 *   status:draft|published|archived (Sotai's page status; any other value → the front matter `status`, e.g. status:todo)
 *   in:folder/        → path prefix
 *   prop:key=value    → front matter equality (string/number/boolean), prop:key (key exists)
 * Operators AND together; the ACL is the same SQL fragment (accessSql). `SearchHit` gains optional `tags` and `kind`.
 */
export interface SearchQueryAst {
  words: string[];
  phrases: string[];
  excluded: string[];
  tags: string[];
  kinds: PageKind[];
  statuses: PageStatus[];
  /**
   * `status:` values other than Sotai's three (`status:todo`, 16.10.2026): matched against the front matter `status`
   * key as text, case-insensitively — what a vault's own status values need. OR-ed with `statuses` (one operator, one
   * list). Optional: an AST built by hand without it has none.
   */
  statusValues?: string[];
  pathPrefixes: string[];
  props: { key: string; value?: string }[];
}

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  /** Space slug the search is pinned to, or null for all spaces. */
  space: string | null;
  createdAt: string;
}

/** GET /api/me/saved-searches → { searches }; POST { name, query, space } → SavedSearch (max 50 per user); DELETE /api/me/saved-searches/:id → 204. Cookie or PAT (read for GET). */
export const createSavedSearchBodySchema = z.object({
  name: z.string().trim().min(1).max(80),
  query: z.string().trim().min(1).max(500),
  space: z.string().trim().max(200).nullable().default(null),
});

export type CreateSavedSearchBody = z.infer<typeof createSavedSearchBodySchema>;

export interface SavedSearchesResponse {
  searches: SavedSearch[];
}
