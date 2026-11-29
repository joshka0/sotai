import { insertIdentityRow } from './content/indexRow.js';
import { trashRows } from './trash/storeRows.js';
import { renameDocDirect, renameTableFile, renameFormDirect } from './content/rename.js';
export { renameDocDirect, renameTableFile, renameFormDirect };
import { node as authorizationNode, current as authorizationState, transaction as authorizationTransaction, noteContentCommit, noteSpaceChange, transactionDb } from './authorization/store.js';
import { recordRenamedPaths } from './authorization/paths.js';
import type { TrashPolicy } from './authorization/restoredPolicy.js';
import { createHash, randomBytes } from 'node:crypto';
import type { SpaceKind } from '../shared/personalSpaces.js';
/** Page bodies, logical paths and derived metadata live in Postgres.
 * Structural writes share the authorization transaction and lock content rows.
 * Binary payloads live in the immutable asset store.
 */
import * as path from 'node:path';
import type { PoolClient } from 'pg';
import matter from 'gray-matter';
import { ulid } from 'ulidx';
import type { CreatePageBody, FormDoc, PageKind, PageMeta, PageStatus, SavedPageMeta, SpaceAssetMode, SpaceInfo, SpaceVisibility, TableColumn, TableDoc, TableView, TreeNode } from '../shared/contracts.js';
import { readCopyContent, insertCopyContent } from './content/copiedContent.js';
import { INDEX_META_VERSION, officeFormat } from '../shared/contracts.js';
import { pageFileKind } from './content/pageKind.js';
import { queueOcrAfterCommit } from './ocr/store.js';
import { savedMeta } from './content/savedPage.js';
import { indexNewTextPages, type TextPageSeed } from './content/newTextPages.js';
import { badRequest, conflict, forbidden, notFound } from './errors.js';
import { translitSlug } from './translit.js';
import { query, queryOne, withSavepoint, type Db } from './db/pool.js';
import { countTrashChildren, isUniqueViolation, posixParent } from './content/storageHelpers.js';
import { isConnectionFailure } from './content/connectionFailure.js';
import { baseFileStem, copyStemFor, normalizeFileStem, sanitizeFilenameStem } from './content/naming.js';
import * as content from './content/pageContent.js';
import { moveTreeFiles, moveContentPaths } from './content/moveContent.js';
import { pageDirOccupied, pagePathOccupied, pathDerivedTitle, uniqueRelPath } from './content/pagePath.js';
import { titleFallback } from './content/pageTitle.js';
import { replaceDocText, docYDocHasText, normalizeDocEol } from './content/docYDoc.js';
import { withSpaceLock } from './db/redis.js';
import * as links from './links.js';
import { encodeCell, isTableParseError, parseTableFile, serializeTableFile } from '../shared/tables/index.js';
import { deriveFieldsFromColumns, isFormParseError, parseFormFile, serializeFormFile, systemColumns } from '../shared/forms/index.js';
import { decodeScenePayload, extractScenePayload } from './confluenceWhiteboard.js';
import { AGENT_FOLDER } from './agentPath.js';
import { serverText } from './serverText.js';
import { docIndexText, docIndexTextAsync } from './indexText.js';
import { withInitialProperties } from './initialProperties.js';
import { formDocToPlainText, tableDocToPlainText } from './pagePlainText.js';
import { carryFrontmatterKeys, mergeFrontmatter, writeFrontmatterKeys, type SotaiFrontmatter, type FrontmatterKeyEdit } from './frontmatter.js';
import { splitStoredFile } from './frontmatterBlock.js';
export { splitStoredFile };
import * as propsSidecar from './propsSidecar.js';
import { ownProperties, reservedKeysOf } from './reservedPropertyKeys.js';
import * as spaceFiles from './spaceFiles.js';
import { starterBaseText } from './bases/starterBase.js';


const TEMPLATES_DIR_NAME = '_templates';

/** Sentinel for pages with no explicit `order`: sorts after every explicitly-ordered sibling. */
export const ORDER_SENTINEL = Number.MAX_SAFE_INTEGER;

export interface PageIndexEntry {
  id: string;
  space: string;

  relPath: string;
  kind: PageKind;
  /** True when this entry represents its containing directory in the tree (index.md, or README.md when index.md is absent there). */
  isIndex: boolean;
  /** POSIX dir containing this file, relative to the content root ("" for root-level files). */
  dirPath: string;
  title: string;
  order: number;
  explicitOrder?: number;
  status: PageStatus;
  explicitStatus?: PageStatus;
  icon?: string;
  cover?: string;
  updatedAt: string;
  /**
   * Cached plain-text content — used for search and as a GET fallback. For
   * docs: the raw markdown body. For tables (round 26): the denormalized
   * "column name: value" text (see tableDocToPlainText below) plus the
   * surrounding head/tail prose. Boards never populate this.
   */
  body?: string;

  frontmatter?: Record<string, unknown>;

}


import { readCommittedBody } from './content/pagePath.js';
export { readCommittedBody } from './content/pagePath.js';

function dirBasename(p: string): string {
  const i = p.lastIndexOf('/');
  return i === -1 ? p : p.slice(i + 1);
}


/** Guards a `parentPath`/`toParentPath` param: no leading "/", no "..", no traversal tricks. */
export function normalizeDirParam(p: string): string {
  const segments = (p ?? '')
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && s !== '.');
  if (segments.some((s) => s === '..' || s.includes('\0'))) throw badRequest('invalid path');
  return segments.join('/');
}

/** Resolves a relative link path (may contain "..") against the space root; rejects escapes. */
function normalizeResolvePath(p: string): string {
  const segments: string[] = [];
  for (const seg of (p ?? '').trim().split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (segments.length === 0) throw badRequest('path escapes the space root');
      segments.pop();
    } else {
      segments.push(seg);
    }
  }
  return segments.join('/');
}

function humanize(slug: string): string {
  return slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function isUnderTemplates(relPath: string): boolean {
  return relPath === TEMPLATES_DIR_NAME || relPath.startsWith(`${TEMPLATES_DIR_NAME}/`);
}

// ---------------------------------------------------------------------------
// Text helpers: slugs, titles, frontmatter
// ---------------------------------------------------------------------------


import { ensureLeadingTitle, extractH1, numericOrder, replaceFirstH1, validStatus, validStringField } from './content/pageFields.js';
export { ensureLeadingTitle, extractH1, numericOrder, replaceFirstH1, validStatus, validStringField };

/** The Sotai keys of a doc's whole-file text, or undefined when its front matter is not YAML. */
export function readSotaiKeys(raw: string): SotaiFrontmatter | undefined {
  let data: Record<string, unknown>;
  try {
    data = matter(raw, {}).data as Record<string, unknown>;
  } catch (err) {
    if (err instanceof Error && err.name === 'YAMLException') return undefined;
    throw err;
  }
  return { order: numericOrder(data.order), status: validStatus(data.status), icon: validStringField(data.icon), cover: validStringField(data.cover) };
}

/** The current Sotai keys, so a body write keeps them. Front matter that is not YAML has none: mergeFrontmatter keeps its bytes. */
export function currentSotaiKeys(raw: string): SotaiFrontmatter {
  return readSotaiKeys(raw) ?? {};
}


/**
 * A doc body in the form two bodies are compared in: a trailing newline
 * guaranteed. A collab room's Y.Text has no such guarantee (a user who typed at
 * the end of the page leaves it without one), and neither has a file — Sotai
 * keeps a file's missing final newline (mergeFrontmatter) — so bindState
 * compares docFileBody(FILE) with docFileBody(Y.Text) when it decides whether
 * the file "moved on" while the room was away. Without it a page whose text
 * merely lacks the final "\n" looked changed on every resume and got its whole
 * body replaced (delete + reinsert), which a client holding edits on top of the
 * old text merges as a doubling.
 */
export function docFileBody(body: string): string {
  return body.endsWith('\n') ? body : `${body}\n`;
}

/** Same file text, as far as a reader can tell: line endings and the final newline aside. */
function sameDocText(a: string, b: string): boolean {
  const lf = (s: string) => (s.includes('\r') ? s.replace(/\r\n?/g, '\n') : s);
  return docFileBody(lf(a)) === docFileBody(lf(b));
}


/** The name writeFileAtomic gives its temp files: `.<file>.<pid>.<random>.tmp`. */
const ATOMIC_TEMP_RE = /^\..+\.\d+\.[0-9a-z]+\.tmp$/;


/**
 * A client may PUT a full file (frontmatter block + body) instead of a bare
 * body — the collab Y.Text only ever carries the body, but round 5's "icon
 * picker writes through PUT markdown (frontmatter block)" implies the
 * client-authored payload can legitimately include one. Detected defensively
 * so either shape works; id/order/status in a submitted frontmatter block
 * are never trusted (the server stays authoritative for those).
 */
export function splitLeadingFrontmatter(markdown: string): { icon?: string; cover?: string; body: string; block?: string } {
  const { block, body } = splitStoredFile(markdown);
  if (!block) return { body: markdown };
  let data: Record<string, unknown>;
  try {
    data = matter(block, {}).data as Record<string, unknown>; // options: no gray-matter cache, so a bad block fails every time
  } catch (err) {
    if (err instanceof Error && err.name === 'YAMLException') throw badRequest(`the submitted front matter is not valid YAML: ${err.message}`);
    throw err;
  }
  return { icon: validStringField(data.icon), cover: validStringField(data.cover), body, block };
}

/**
 * Sets (or, with `undefined`, removes) top-level `order` and `icon` keys in
 * `raw`'s leading frontmatter block, leaving every OTHER key and the whole body
 * exactly as they were. Used for `.table.md` files, whose frontmatter is the
 * table SCHEMA owned by shared/tables/codec.ts — persistDocFrontmatter would
 * throw the schema away, and re-serializing through the codec would need
 * `order` threaded through TableDoc. `lineWidth: -1` matches the codec's own
 * dump options so long labels/descriptions still never wrap.
 */
export function withTablePageFields(raw: string, order: number | undefined, icon: string | undefined, carryFrom?: string): string {
  // Only these two keys are edited (writeFrontmatterKeys): every other key — the schema, and since 15.10.2026 the
  // page's own properties — keeps its bytes (a re-serialization used to turn `due: 2024-05-01` into a timestamp).
  const out = writeFrontmatterKeys(
    raw,
    new Map<string, FrontmatterKeyEdit>([
      ['order', order === undefined ? { remove: true } : { set: order }],
      ['icon', icon === undefined ? { remove: true } : { set: icon }],
    ]),
  );
  if (carryFrom === undefined) return out;
  // The page's own properties sit next to the reserved keys the codec rebuilt from: carried over from the file as
  // it was, byte for byte (reservedPropertyKeys.ts).
  let marker: unknown;
  try {
    marker = matter(out, {}).data.sotai;
  } catch {
    marker = undefined;
  }
  const kind = marker === 'form' ? 'form' : 'table';
  const reserved = reservedKeysOf(kind)!;
  // An old file names its kind with the old key: read as the current one, it is reserved and not carried.
  return carryFrontmatterKeys(out, rewriteLegacyMarkers(carryFrom), (key) => !reserved.has(key));
}

// The board file's leading sotai-* comment block lives in its own module.
import { rewriteLegacyMarkers } from '../shared/legacyMarkers.pure.js';
import { splitBoardHeader, extractBoardId, withBoardId, withBoardHeader, hasExcalidrawScenePayload, excalidrawLiveElementCount } from './content/boardFile.js';
export { splitBoardHeader, extractBoardId, withBoardId, withBoardHeader } from './content/boardFile.js';

// ---- pages_index row <-> PageIndexEntry mapping ----

export interface PagesIndexRow {
  id: string;
  space_slug: string;
  path: string;
  kind: PageKind;
  title: string;
  sort_order: number | null;
  status: PageStatus | null;
  icon: string | null;
  cover: string | null;
  updated_at: string;
  plain_text: string | null;
  is_index: boolean;
}

export function rowToEntry(row: PagesIndexRow): PageIndexEntry {
  const relPath = row.path;
  return {
    id: row.id,
    space: row.space_slug,
    relPath,
    kind: row.kind,
    isIndex: row.is_index,
    dirPath: posixParent(relPath),
    title: row.title,
    order: row.sort_order ?? ORDER_SENTINEL,
    explicitOrder: row.sort_order ?? undefined,
    status: row.status ?? 'published',
    explicitStatus: row.status ?? undefined,
    icon: row.icon ?? undefined,
    cover: row.cover ?? undefined,
    updatedAt: new Date(row.updated_at).toISOString(),
    body: row.plain_text ?? undefined,
  };
}



export { capForTsvector } from './indexV2/searchText.js';


/**
 * Obsidian Bases (16.10.2026): a `.base` file becomes a kind:'base' page — the
 * id machinery of a pdf (the file is Obsidian's YAML and carries no id; order
 * and icon live in the row), searchable by title. Its content is read when the
 * page is opened (server/bases

/**
 * Round 26 (DATA TABLES), spec §11: FTS content for a table page is the
 * denormalized "column name: value" text of every row, plus the free prose
 * above/below the table (`head`/`tail` — head includes the H1). Exported so
 * server/tables/service.ts's direct (non-collab) write path can recompute
 * the same plain_text after a mutation without duplicating this logic.
 */



// ---------------------------------------------------------------------------
// Read API
// ---------------------------------------------------------------------------

export function toPageMeta(e: PageIndexEntry): PageMeta {
  // ORDER_SENTINEL (MAX_SAFE_INTEGER) is an internal "sorts after every explicitly
  // ordered sibling" marker used by getTree()'s sort — boards always carry it (they
  // have nowhere to persist an explicit order) and so does any doc without one.
  // getTree() captures its own sort key straight from PageIndexEntry.order before
  // ever calling toPageMeta, so remapping it to a sane default only HERE, in the
  // serialized response, cannot change actual sibling ordering.
  const order = e.order === ORDER_SENTINEL ? 0 : e.order;
  const meta: PageMeta = { id: e.id, space: e.space, path: e.relPath, kind: e.kind, title: e.title, order, status: e.status, updatedAt: e.updatedAt };
  if (e.icon) meta.icon = e.icon;
  if (e.cover) meta.cover = e.cover;
  return meta;
}

export async function getEntry(id: string): Promise<PageIndexEntry | undefined> {
  if (id.startsWith('dir:')) throw badRequest('not a page id (synthetic folder node)');
  const row = await queryOne<PagesIndexRow>('SELECT * FROM pages_index WHERE id = $1', [id]);
  return row ? rowToEntry(row) : undefined;
}

export async function requireEntry(id: string): Promise<PageIndexEntry> {
  const entry = await getEntry(id);
  if (!entry) throw notFound('page');
  return entry;
}


/** The page's index entry read on `db`: a callback that holds a transaction's row lock reads through its client (ADR 0025 R6). */
export async function readEntry(db: Db, id: string): Promise<PageIndexEntry> {
  const row = (await db.query<PagesIndexRow & Record<string, unknown>>('SELECT * FROM pages_index WHERE id = $1', [id])).rows[0];
  if (!row) throw notFound('page');
  return rowToEntry(row);
}

export async function getEntryIdByExactPath(space: string, relPath: string): Promise<string | undefined> {
  const row = await queryOne<{ id: string }>('SELECT id FROM pages_index WHERE space_slug = $1 AND path = $2', [space, relPath]);
  return row?.id;
}

/**
 * Round FORMS bugfix (owner repro, 22.09.2026: "Edit form" permanently
 * refused to save with a "waiting for the table" banner). `form.table` is a
 * space-root-relative path snapshotted once, at pairing time (createPage's
 * 'form' branch / createFormFromTable) — see shared/forms/codec.ts's own doc
 * comment for why it's root-relative at all. Nothing ever rewrites it
 * afterwards: movePage and renamePageSlug both change a page's relPath (the
 * form's own, the table's, or an ancestor directory's) with a plain
 * `fs.rename`, and neither one — nor collab.renamePageSlug's backlink sweep,
 * which only patches markdown `[[links]]` inside OTHER 'doc' pages' bodies —
 * ever touches a form's `table:` frontmatter. So the very first move or slug
 * rename touching either side of the pair leaves `form.table` pointing at a
 * path nothing lives at any more, and `getEntryIdByExactPath` 404s forever.
 *
 * Self-heals by falling back to the pair's actual TREE position, which
 * move/rename can desync from the stored path but can never itself corrupt:
 * ids are stable, and the "leaf page + same-named sibling directory =
 * children" convention (see getSubtree's own doc comment) is exactly the
 * shape createPage/createFormFromTable used to set the pair up in the first
 * place, in either direction (server/forms/service.test.ts pins both):
 *
 *  (a) "+ → Form": the table is the form's own CHILD (nested in
 *      `<formStem>/`) — covers a renamed/moved TABLE (or an ancestor of just
 *      the table) while the form itself stayed put, which is what a sidebar
 *      still showing the table as the form's child (this bug's own repro)
 *      implies happened.
 *  (b) "Create a form" on an existing table: the form is the table's own
 *      child instead — covers the same desync the other direction round.
 *
 * Returns the fresh entry (not just an id) so the caller can compare
 * `.relPath` against the stale stored value and decide whether to self-heal
 * the file.
 */
export async function resolvePairedTableEntry(formEntry: PageIndexEntry, tableRelPath: string): Promise<PageIndexEntry | undefined> {
  const byPathId = await getEntryIdByExactPath(formEntry.space, tableRelPath);
  if (byPathId) {
    const entry = await getEntry(byPathId);
    if (entry && entry.kind === 'table') return entry;
  }

  const entries = await listEntries(formEntry.space);

  // (a) the table nested as this form's own child directory.
  const formStem = relPathStem(formEntry.relPath, 'form');
  const childDir = formEntry.dirPath ? `${formEntry.dirPath}/${formStem}` : formStem;
  const childTable = entries.find((e) => e.kind === 'table' && e.dirPath === childDir);
  if (childTable) return childTable;

  // (b) this form nested as ITS OWN table's child directory (one level up).
  if (formEntry.dirPath) {
    const parentDir = posixParent(formEntry.dirPath);
    const parentStem = dirBasename(formEntry.dirPath);
    const parentTable = entries.find((e) => e.kind === 'table' && e.dirPath === parentDir && relPathStem(e.relPath, 'table') === parentStem);
    if (parentTable) return parentTable;
  }

  return undefined;
}

export async function listEntries(space?: string): Promise<PageIndexEntry[]> {
  const rows = space
    ? await query<PagesIndexRow>('SELECT * FROM pages_index WHERE space_slug = $1', [space])
    : await query<PagesIndexRow>('SELECT * FROM pages_index');
  return rows.map(rowToEntry);
}

/** The ids of a space's indexed pages, without reading their rows. */
export async function listEntryIds(space: string): Promise<Set<string>> {
  const rows = await query<{ id: string }>('SELECT id FROM pages_index WHERE space_slug = $1', [space]);
  return new Set(rows.map((r) => r.id));
}

/** A space's indexed pages whose path starts with `prefix`. */
export async function listEntriesUnder(space: string, prefix: string): Promise<PageIndexEntry[]> {
  const rows = await query<PagesIndexRow>('SELECT * FROM pages_index WHERE space_slug = $1 AND starts_with(path, $2)', [space, prefix]);
  return rows.map(rowToEntry);
}

export async function spaceExists(space: string): Promise<boolean> {
  if (!space || space.includes('/') || space.includes('\\')) return false;
  const row = await queryOne<{ exists: boolean }>('SELECT EXISTS(SELECT 1 FROM spaces WHERE slug = $1) AS exists', [space]);
  return row?.exists ?? false;
}

interface SpaceRow {
  slug: string;
  name: string;
  root_title: string | null;
  page_count: string;
  asset_mode: SpaceAssetMode;
  /** Round 27 (access and rights): 'private' (default) or 'instance' — see docs/spec-access.md §3. Not exercised by this module's own access checks (that's server/auth/session.ts's effectiveRole/membershipsFor); carried through purely so SpaceInfo can report it. */
  visibility: SpaceVisibility;
  kind: SpaceKind;
}

function rowToSpaceInfo(r: SpaceRow): SpaceInfo {
  return {
    slug: r.slug,

    name: r.name,
    pageCount: Number(r.page_count),
    assetMode: r.asset_mode,
    visibility: r.visibility,
    kind: r.kind,
  };
}

const SPACE_SELECT_BASE = `SELECT s.slug, s.name, s.asset_mode, s.visibility, s.kind, COUNT(p.id) AS page_count
  FROM spaces s LEFT JOIN pages_index p ON p.space_slug = s.slug`;
const SPACE_GROUP_BY = `GROUP BY s.slug`;

export async function listSpaces(): Promise<SpaceInfo[]> {
  const rows = await query<SpaceRow>(`${SPACE_SELECT_BASE} ${SPACE_GROUP_BY} ORDER BY s.name`);
  return rows.map((r) => rowToSpaceInfo(r));
}

export async function getSpaceInfo(space: string): Promise<SpaceInfo | undefined> {
  const row = await queryOne<SpaceRow>(`${SPACE_SELECT_BASE} WHERE s.slug = $1 ${SPACE_GROUP_BY}`, [space]);
  return row ? rowToSpaceInfo(row) : undefined;
}

/**
 * `.agent/**` page counts (owner spec, 21.09.2026; widened 22.09.2026) — one
 * cheap grouped query for `SpaceInfo.agentRules`. Called with every space the
 * caller is a MEMBER of, not just ones they administer: routes.ts sends the
 * resulting `used`/`pages` to every member (so a viewer can tell rules exist
 * at all), and only gates the `path` link on admin-ness client-side — this
 * function itself returns a COUNT only, never anything from inside `.agent`
 * that a non-admin isn't already allowed to know. A slug with zero `.agent`
 * pages is simply absent from the returned map.
 */
export async function countAgentPages(spaces: readonly string[]): Promise<Map<string, number>> {
  if (spaces.length === 0) return new Map();
  const rows = await query<{ space_slug: string; count: string }>(
    `SELECT space_slug, COUNT(*) AS count FROM pages_index
      WHERE space_slug = ANY($1::text[]) AND (path = $2 OR path LIKE $3)
      GROUP BY space_slug`,
    [spaces, AGENT_FOLDER, `${AGENT_FOLDER}/%`],
  );
  return new Map(rows.map((r) => [r.space_slug, Number(r.count)]));
}

/**
 * Builds the space's page tree, mixing real pages (index.md/README.md self
 * nodes, same-named X.md + X/ parent pages, and leaves) with synthetic
 * 'folder' nodes only for directories that genuinely have no page of their
 * own. A same-named page claims the directory as its child container, so the
 * sidebar never renders X.md beside a misleading folder X.
 * `_templates/` is excluded (round 5 — reachable via listTemplates instead).
 */
export async function getTree(space: string, allowedPageIds?: ReadonlySet<string>, allowedFolderIds?: ReadonlySet<string>): Promise<TreeNode[]> {
  if (!(await spaceExists(space))) throw notFound('space');
  const entries = (await listEntries(space)).filter((e) => !isUnderTemplates(e.relPath) && (!allowedPageIds || allowedPageIds.has(e.id)));

  const folders = (await authorizationState()).nodes.filter(n => !n.deleted && n.space === space && n.type === 'folder' && !isUnderTemplates(n.path));
  const folderIds = new Map(folders.map(n => [n.path,n.id]));
  const folderNames = new Map(folders.map(n => [n.path,n.name]));
  const awaitedSpaceName = (await getSpaceInfo(space))!.name;
  const neededDirs = new Set<string>(['']);
  function markNeeded(d: string): void {
    let cur = d;
    for (;;) {
      if (neededDirs.has(cur)) return;
      neededDirs.add(cur);
      if (cur === '') return;
      cur = posixParent(cur);
    }
  }
  // Every entry's OWN dirPath must exist as a node (a leaf needs its container to place
  // it under; an index entry's dirPath IS the directory it represents, so it also needs
  // to exist as a node — to appear as a child of ITS OWN parent). markNeeded walks the
  // whole ancestor chain, so this alone also synthesizes any in-between directory that
  // has no entry of its own (e.g. a folder two levels deep with nothing at level one).
  for (const e of entries) markNeeded(e.dirPath);
  for (const [rel,id] of folderIds) if (allowedFolderIds?.has(id) || !allowedPageIds) markNeeded(rel);

  const subdirsOf = new Map<string, string[]>();
  for (const d of neededDirs) {
    if (d === '') continue;
    const parent = posixParent(d);
    if (!subdirsOf.has(parent)) subdirsOf.set(parent, []);
    subdirsOf.get(parent)!.push(d);
  }
  const leavesOf = new Map<string, PageIndexEntry[]>();
  for (const e of entries) {
    if (!leavesOf.has(e.dirPath)) leavesOf.set(e.dirPath, []);
    leavesOf.get(e.dirPath)!.push(e);
  }

  // Form (b): a plain page X.md (or a board/table equivalent) next to X/ is
  // the page for that directory, just as X/index.md is in form (a). Only an
  // unambiguous single page may claim a directory; on an externally-created
  // name collision we keep the synthetic folder rather than hiding a page.
  const claimCandidates = new Map<string, PageIndexEntry[]>();
  for (const e of entries) {
    const stem = relPathStem(e.relPath, e.kind);
    const candidate = e.dirPath ? `${e.dirPath}/${stem}` : stem;
    if (!neededDirs.has(candidate)) continue;
    const candidates = claimCandidates.get(candidate) ?? [];
    candidates.push(e);
    claimCandidates.set(candidate, candidates);
  }
  const claimedSelfForDir = new Map<string, PageIndexEntry>();
  for (const [dirPath, candidates] of claimCandidates) {
    if (candidates.length === 1) claimedSelfForDir.set(dirPath, candidates[0]);
  }
  const claimedPageIds = new Set(Array.from(claimedSelfForDir.values(), (e) => e.id));

  function buildDirNodes(dirPath: string): TreeNode[] {
    const self = claimedSelfForDir.get(dirPath);
    const scored: Array<{ order: number; title: string; node: TreeNode }> = [];

    for (const leaf of leavesOf.get(dirPath) ?? []) {
      if (claimedPageIds.has(leaf.id)) continue;
      scored.push({ order: leaf.order, title: leaf.title, node: { ...toPageMeta(leaf), children: [] } });
    }
    for (const sub of subdirsOf.get(dirPath) ?? []) {
      const subSelf = claimedSelfForDir.get(sub);
      for (const node of buildDirNodes(sub)) scored.push({ order: subSelf ? subSelf.order : node.order || ORDER_SENTINEL, title: subSelf ? subSelf.title : node.title, node });
    }
    scored.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
    const children = scored.map((s) => s.node);

    if (self) return [{ ...toPageMeta(self), children }];
    const folderId = folderIds.get(dirPath);
    if (dirPath && (!folderId || (allowedFolderIds && !allowedFolderIds.has(folderId)))) return children;

    const updatedAt = children.length > 0 ? children.reduce((max, c) => (c.updatedAt > max ? c.updatedAt : max), children[0].updatedAt) : new Date().toISOString();
    return [{
      id: dirPath === '' ? space : folderId!,
      space,
      path: dirPath,
      kind: 'folder',
      title: dirPath === '' ? (awaitedSpaceName) : folderNames.get(dirPath) ?? humanize(dirBasename(dirPath)),
      order: ORDER_SENTINEL,
      status: 'published',
      updatedAt,
      children,
    }];
  }

  return buildDirNodes('');
}

// ---------------------------------------------------------------------------
// One page's subtree (round 13's ::pagetree directive; server side landed in
// round 25 as a prod bug fix — web/src/markdown/PageTree.tsx has always
// fetched GET /api/pages/:id/subtree, and the route simply did not exist, so
// EVERY ::pagetree on the instance 404'd and degraded to "no child pages").
// ---------------------------------------------------------------------------

/**
 * A node of GET /api/pages/:id/subtree. Deliberately narrower than TreeNode:
 * every node here is a REAL, navigable page (the client links straight to
 * /s/:space/p/:id), so there is no synthetic `dir:` folder node in this
 * shape — see collectDirChildren below for what happens to a directory that
 * has no page of its own. A pending shared/contracts.ts addition.
 */
export interface SubtreeNode {
  id: string;
  space: string;
  path: string;
  title: string;
  icon?: string;
  children: SubtreeNode[];
}

export const SUBTREE_MIN_DEPTH = 1;
export const SUBTREE_MAX_DEPTH = 5;
export const SUBTREE_DEFAULT_DEPTH = 2;

/**
 * 1..5, default 2 — the same range and default the directive's own attribute
 * parser uses on the client (web/src/markdown/pagetreeSplit.ts's
 * parsePagetreeDepth), so a hand-typed `?depth=99` can never make the server
 * walk further than the directive itself ever asks for.
 */
export function clampSubtreeDepth(raw: string | number | null | undefined): number {
  if (raw === null || raw === undefined || raw === '') return SUBTREE_DEFAULT_DEPTH;
  const n = typeof raw === 'number' ? Math.trunc(raw) : Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return SUBTREE_DEFAULT_DEPTH;
  return Math.min(SUBTREE_MAX_DEPTH, Math.max(SUBTREE_MIN_DEPTH, n));
}

/** `notes/plan.md` -> `plan`, `notes/board.excalidraw.svg` -> `board`, `notes/weekly.table.md` -> `weekly`. */

export function relPathStem(relPath: string, kind: PageKind): string {
  const base = dirBasename(relPath);
  if (kind === 'board') return base.slice(0, -'.excalidraw.svg'.length);
  // Same whole-suffix rule as titleFallback above: slicing only '.md' off a table
  // left a bogus '.table', so a table's child directory came out as `weekly.table`.
  if (kind === 'table') return base.slice(0, -'.table.md'.length);
  // Same whole-suffix rule, round FORMS.
  if (kind === 'form') return base.slice(0, -'.form.md'.length);
  // A pdf leaf has no sibling children directory in practice (nothing ever
  // creates one), but this must still return a sane stem — same rule as
  // every other kind — for the isDirectory() probe above to check the right
  // path instead of a mangled one.
  if (kind === 'artifact') return base.slice(0, -'.html'.length);
  if (kind === 'pdf') return base.slice(0, -'.pdf'.length);
  if (kind === 'base') return base.slice(0, -'.base'.length);
  // Round OFFICE: same "no real sibling children directory in practice, but
  // still return a sane stem" rule as pdf above.
  if (kind === 'office') {
    const fmt = officeFormat(relPath);
    return fmt ? base.slice(0, -(fmt.length + 1)) : base;
  }
  return base.slice(0, -'.md'.length);
}

/**
 * The children of one page, `depth` levels deep. Two page shapes have
 * children, and getTree models both of them as well:
 *
 *  (a) the page IS a directory's index (index.md, or README.md when there is
 *      no index.md) — its children are that directory's other entries. This
 *      is exactly getTree's model, scoped to one subtree.
 *
 *  (b) the page is a plain file `X.md` sitting NEXT TO a directory `X/`.
 *      `X/`'s contents are X.md's children, and `X/` is not also listed as a
 *      sibling of X.md (see claimedDirs) — it would otherwise appear twice.
 *
 * A directory with no page of its own (no index.md/README.md, and no
 * same-named sibling file claiming it) is TRANSPARENT: its contents are
 * hoisted into the level where it would have sat, keeping their own sort
 * order. It cannot be a node itself — this response shape has only navigable
 * pages in it — and dropping it would silently hide every real page beneath
 * it, which is the exact failure this endpoint exists to fix.
 */
export async function getSubtree(entry: PageIndexEntry, depth: number, allowedPageIds?: ReadonlySet<string>): Promise<SubtreeNode[]> {
  const entries = (await listEntries(entry.space)).filter((e) => !isUnderTemplates(e.relPath) && (!allowedPageIds || allowedPageIds.has(e.id)));

  const selfForDir = new Map<string, PageIndexEntry>();


  const leavesOf = new Map<string, PageIndexEntry[]>();
  for (const e of entries) {
    const list = leavesOf.get(e.dirPath) ?? [];
    list.push(e);
    leavesOf.set(e.dirPath, list);
  }

  // Every directory that exists at all, including in-between ones with no
  // entry of their own (same ancestor walk getTree does).
  const allDirs = new Set<string>(['']);
  for (const e of entries) {
    let cur = e.dirPath;
    for (;;) {
      if (allDirs.has(cur)) break;
      allDirs.add(cur);
      if (cur === '') break;
      cur = posixParent(cur);
    }
  }
  const subdirsOf = new Map<string, string[]>();
  for (const d of allDirs) {
    if (d === '') continue;
    const parent = posixParent(d);
    const list = subdirsOf.get(parent) ?? [];
    list.push(d);
    subdirsOf.set(parent, list);
  }

  /** The directory whose contents are this page's children, if any. */
  function childDirOf(e: PageIndexEntry): string | undefined {
    const stem = relPathStem(e.relPath, e.kind);
    const candidate = e.dirPath ? `${e.dirPath}/${stem}` : stem;
    return allDirs.has(candidate) ? candidate : undefined;
  }

  const claimedDirs = new Set<string>();
  for (const e of entries) {
    const dir = childDirOf(e);
    if (dir !== undefined) claimedDirs.add(dir);
  }

  interface Scored {
    order: number;
    title: string;
    node: SubtreeNode;
  }

  function nodeFor(e: PageIndexEntry, remaining: number): SubtreeNode {
    const node: SubtreeNode = { id: e.id, space: e.space, path: e.relPath, title: e.title, children: [] };
    if (e.icon) node.icon = e.icon;
    const dir = childDirOf(e);
    if (dir !== undefined && remaining > 1) node.children = collectDirChildren(dir, remaining - 1).map((s) => s.node);
    return node;
  }

  // Recursion always descends (an index page's own directory only ever yields
  // its leaves and strictly deeper subdirectories; a leaf's claimed directory
  // is strictly deeper than the leaf) — no cycle is reachable, and `remaining`
  // bounds it regardless.
  function collectDirChildren(dir: string, remaining: number): Scored[] {
    const out: Scored[] = [];
    for (const leaf of leavesOf.get(dir) ?? []) {
      out.push({ order: leaf.order, title: leaf.title, node: nodeFor(leaf, remaining) });
    }
    for (const sub of subdirsOf.get(dir) ?? []) {
      if (claimedDirs.has(sub)) continue; // already nested under its same-named sibling file
      const self = selfForDir.get(sub);
      if (self) out.push({ order: self.order, title: self.title, node: nodeFor(self, remaining) });
      else out.push(...collectDirChildren(sub, remaining)); // transparent directory
    }
    out.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
    return out;
  }

  const rootDir = childDirOf(entry);
  if (rootDir === undefined) return [];
  return collectDirChildren(rootDir, depth).map((s) => s.node);
}

/** _templates/*.md — round 5's "create from template". viewer+ (checked by the route). */
export async function listTemplates(space: string): Promise<PageMeta[]> {
  if (!(await spaceExists(space))) throw notFound('space');
  const entries = await listEntries(space);
  return entries.filter((e) => isUnderTemplates(e.relPath) && e.kind === 'doc').map(toPageMeta);
}

// ---------------------------------------------------------------------------
// Write API
// ---------------------------------------------------------------------------


/** Characters a wikilink target (or a file name inside one) cannot carry: path separators, `#` `|` `^` (link syntax), `:`, `[` `]`, `%` and control characters. */
export const FILE_STEM_FORBIDDEN_RE = /[/\\#|^:[\]%\u0000-\u001f\u007f]/;
/** Longest file name (bytes) most filesystems take is 255; room is left for `-12` and `.md`. */
export const FILE_STEM_MAX_BYTES = 240;


/**
 * Initial content for `createPage` — what the CLIENT already wrote into its
 * local Y.Doc while offline (see `decodeClientState` in collab.ts, the only
 * producer). Only `kind: 'doc'` reads `docBody` and only `kind: 'board'` reads
 * `boardSvg`; both are ignored for every other kind, and both are optional so
 * a blank page still gets the ordinary starter file.
 */
export interface CreatePageInitial {
  /** The markdown BODY (no frontmatter) — becomes the file body instead of `# <title>`. */
  docBody?: string;
  /** A rendered `.excalidraw.svg` with the scene embedded — replaces the blank 1x1 starter. */
  boardSvg?: string;
  /** kind 'base': the `.base` YAML (already validated by the caller) instead of the starter view. */
  baseSource?: string;
  /** An offline create's own Yjs state, stored on the row in the create transaction (finding 3). */
  ydoc?: Uint8Array;
}


/** `language` decides the language of the default names written INTO a new file (the first view of a data table, the first field of a form's table). */
export async function createPage(body: CreatePageBody, initial?: CreatePageInitial, language?: string): Promise<PageMeta> {
  let title = body.title.trim();
  if (!title) throw badRequest('title is required');
  // An OFFLINE-created doc names itself the way any doc does — by its H1 — and the
  // slug below follows that name, so a title the user retyped in the editor before
  // the page ever reached the server wins over the `title` the create form held.
  // Whitespace-only content counts as "nothing supplied": the starter (`# <title>`)
  // keeps the page findable by name, where an empty file would be titled by its slug.
  const docBody = body.kind === 'doc' && initial?.docBody?.trim() ? initial.docBody : undefined;
  if (docBody !== undefined) title = extractH1(docBody) ?? title;
  const boardSvg = body.kind === 'board' && initial?.boardSvg ? initial.boardSvg : undefined;

  if (body.properties !== undefined && body.kind !== 'doc') throw badRequest('properties can be set only when a document is created');
  if (body.kind === 'pdf' || body.kind === 'office' || body.kind === 'artifact') throw badRequest('pdf/office pages are created by uploading a file, not by this endpoint');

  const fileStem = body.kind === 'doc' && body.fileStem !== undefined ? normalizeFileStem(body.fileStem) : undefined;
  if (!(await spaceExists(body.space))) throw notFound('space');

  return withSpaceLock(body.space, async () => {
    const parentPath = normalizeDirParam(body.parentPath);

    let id = ulid();
    let relPath: string;

    const seeds: TextPageSeed[] = [];
    if (body.kind === 'board') {
      relPath = await uniqueRelPath(body.space, parentPath, translitSlug(title), '.excalidraw.svg');

      const svg = withBoardHeader(
        boardSvg ?? '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" viewBox="0 0 1 1"></svg>\n',
        id,
        undefined,
        title,
        undefined,
      );
      seeds.push({ id, relPath, text: svg, ydoc: initial?.ydoc, title });
    } else if (body.kind === 'table') {
      // Round 26 (DATA TABLES), spec §8: created via the SAME endpoint as a doc/board
      // (kind: 'table'), optionally with a `columns` template. Starter file is
      // empty-but-VALID — a single default view (named in the user's language, per spec §5: "The first
      // view is created automatically when the table is created") and zero rows — serialized
      // through the shared codec so it's byte-for-byte what a normal write would
      // produce, never a hand-rolled frontmatter block.
      relPath = await uniqueRelPath(body.space, parentPath, translitSlug(title), '.table.md');
      const doc: TableDoc = {
        meta: { id, version: 1, rowIds: 'column' },
        head: `# ${title}\n\n`,
        tail: '',
        columns: body.columns ?? [],
        views: [
          {
            id: 'all',
            name: serverText('table.defaultView', language),
            columns: { hidden: [], order: [], width: {} },
            sort: [],
            filter: { op: 'and', rules: [] },
            frozen: 0,
            rowHeight: 'short',
          } satisfies TableView,
        ],
        rows: [],
      };
      seeds.push({ id, relPath, text: serializeTableFile(doc), title });
    } else if (body.kind === 'form') {
      // Round FORMS: "+ → Form" creates the form AND its paired data table
      // in one shot (spec: "1:1 pair") — two pages, same starter shape the
      // 'table' branch above uses (a single default view, no rows), sensible
      // default schema: one text column. `id` (this function's own top-level
      // ulid) becomes the FORM's id, since that's the page this call returns —
      // the table gets its own, separate id.
      //
      // Nesting (owner decision, post-merge fix): the table is the FORM's
      // own CHILD page — it lives in the `<formSlug>/` directory next to
      // `<formSlug>.form.md`, the same "leaf page + same-named sibling
      // directory = children" convention every other kind already gets for
      // free (childDirOf/relPathStem, getTree/getSubtree).
      relPath = await uniqueRelPath(body.space, parentPath, translitSlug(title), '.form.md');
      const formStem = relPathStem(relPath, 'form');
      const tableParentPath = parentPath ? `${parentPath}/${formStem}` : formStem;

      const tableId = ulid();
      const tableRelPath = await uniqueRelPath(body.space, tableParentPath, translitSlug(title), '.table.md');
      const starterColumns: TableColumn[] = body.columns ?? [{ id: 'field_1', name: serverText('table.firstField', language), type: 'text' }];
      const tableDoc: TableDoc = {
        meta: { id: tableId, version: 1, rowIds: 'column' },
        head: `# ${title}\n\n`,
        tail: '',
        columns: starterColumns,
        views: [
          {
            id: 'all',
            name: serverText('table.defaultView', language),
            columns: { hidden: [], order: [], width: {} },
            sort: [],
            filter: { op: 'and', rules: [] },
            frozen: 0,
            rowHeight: 'short',
          } satisfies TableView,
        ],
        rows: [],
      };
      seeds.push({ id: tableId, relPath: tableRelPath, text: serializeTableFile(tableDoc), title });

      const formDoc: FormDoc = {
        meta: { id, version: 1 },
        table: tableRelPath,
        title,
        public: false,
        fields: deriveFieldsFromColumns(starterColumns),
        body: '',
      };
      seeds.push({ id, relPath, text: serializeFormFile(formDoc), title });
    } else if (body.kind === 'base') {

      relPath = await uniqueRelPath(body.space, parentPath, baseFileStem(title), '.base');
      seeds.push({ id, relPath, text: initial?.baseSource ?? starterBaseText(parentPath) });
    } else {
      relPath = await uniqueRelPath(body.space, parentPath, fileStem ?? translitSlug(title), '.md');
      const text = mergeFrontmatter(undefined, { id }, docBody ?? `# ${title}\n`);
      seeds.push({ id, relPath, text: body.properties ? await withInitialProperties(text, body.properties, body.space) : text, ydoc: initial?.ydoc, title });
    }
    await indexNewTextPages(body.space, seeds);
    const entry = await getEntry(id);
    if (!entry) throw new Error('internal: page created but not indexed');
    return toPageMeta(entry);
  });
}


/** The text of a base page's `.base` file (Obsidian Bases, 16.10.2026). */
export async function readBaseRaw(id: string): Promise<{ entry: PageIndexEntry; text: string }> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'base') throw badRequest('page is not a base');
  return { entry, text: await readCommittedBody(id) };
}


export async function writeBaseRaw(id: string, transform: (current: string, entry: PageIndexEntry) => string | null | Promise<string | null>): Promise<{ entry: PageIndexEntry; text: string; written: boolean }> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'base') throw badRequest('page is not a base');
  let text = '';
  const result = await content.writePageContent('own', id, async (row) => {
    const next = await transform(row.body, entry);
    if (next === null || next === row.body) return { body: row.body, skip: true };
    text = next;
    return { body: next, version: true };
  });
  if (result.status !== 'committed') return { entry, text, written: false };
  return { entry: await requireEntry(id), text, written: true };
}


async function insertSpaceRow(
  slug: string,
  name: string,
  opts: { createdBy: string | null; ownerId?: string },
): Promise<void> {
  noteSpaceChange(slug);
  try {
    await query(
      `INSERT INTO spaces (slug, name, created_by, kind, owner_id) VALUES ($1,$2,$3,$4,$5)`,
      [slug, name, opts.createdBy, opts.ownerId ? 'personal' : 'team', opts.ownerId ?? null],
    );
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict(opts.ownerId ? 'this person already has a personal space' : 'a space with this slug already exists (try again)');
    throw err;
  }
  // The personal "Undo" history (page_change_history) is keyed by slug and has no
  // foreign key, on purpose. Deleting a space leaves its rows alone — the space sits
  // in the trash and a restore puts it back under the same slug, where they are valid
  // again — so the one moment they can be wrong is HERE: a brand-new space taking a
  // slug that an older, deleted space used. Its first list of changes must be empty.
  // (Also cleans rows that deletions made before this fix left behind.)
  await query('DELETE FROM page_change_history WHERE space_slug = $1', [slug]).catch((error) => {
    // eslint-disable-next-line no-console
    console.error(`[changes] could not clear stale history for new space "${slug}":`, error);
  });
  // The same for assistant analytics: runs and unanswered reports remember the
  // space by slug, and space admins see only their spaces' slugs. A new space
  // taking an old slug must not inherit the old space's conversations — they stay
  // visible to instance admins, without a space.
  await query('UPDATE ai_runs SET space = NULL WHERE space = $1', [slug]).catch((error) => {
    // eslint-disable-next-line no-console
    console.error(`[assistant] could not detach old runs from new space "${slug}":`, error);
  });
  await query('UPDATE ai_unanswered_questions SET space = NULL WHERE space = $1', [slug]).catch((error) => {
    // eslint-disable-next-line no-console
    console.error(`[assistant] could not detach old reports from new space "${slug}":`, error);
  });
}


async function uniqueSpaceSlug(name: string): Promise<string> {
  const base = translitSlug(name);
  let slug = base;
  let n = 2;
  while (await spaceExists(slug) || await authorizationNode(slug)) slug = `${base}-${n++}`;
  return slug;
}


export async function noteSpaceNameChange(space: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  await query('UPDATE spaces SET name = $2 WHERE slug = $1', [space, trimmed]).catch((err) => {
    // eslint-disable-next-line no-console
    console.error(`[sotai-meta] failed to update spaces.name for ${space}:`, err);
  });

}

/** Renames a space without changing its stable slug or its root page H1. */
export async function renameSpace(space: string, name: string): Promise<SpaceInfo> {
  const trimmed = name.trim();
  if (!trimmed) throw badRequest('space name is required');
  if (!(await spaceExists(space))) throw notFound('space');
  await noteSpaceNameChange(space, trimmed);
  const info = await getSpaceInfo(space);
  if (!info) throw notFound('space');
  return info;
}


export async function createSpace(name: string, createdBy: string | null): Promise<SpaceInfo> {
  const trimmed = name.trim();
  if (!trimmed) throw badRequest('space name is required');
  const slug = await uniqueSpaceSlug(trimmed);

  await insertSpaceRow(slug, trimmed, { createdBy });
  const info = await getSpaceInfo(slug);
  if (!info) throw new Error('internal: space created but not indexed');
  return info;
}


/**
 * A personal space for `owner` (ADR 0047, JOS-38). Its slug is `personal-` and random hex: it never comes from the
 * username or name, which can change, and it never changes. The unique index on `owner_id` refuses a second one.
 */
export async function createPersonalSpace(owner: { id: string; name: string }, createdBy: string | null): Promise<SpaceInfo> {
  const name = owner.name.trim() || 'Personal';
  let slug = `personal-${randomBytes(5).toString('hex')}`;

  while (await spaceExists(slug) || await authorizationNode(slug)) slug = `personal-${randomBytes(5).toString('hex')}`;
  await insertSpaceRow(slug, name, { createdBy, ownerId: owner.id });
  const info = await getSpaceInfo(slug);
  if (!info) throw new Error('internal: space created but not indexed');
  return info;
}

/** The owners that already have a personal space. */
export async function personalSpaceOwners(): Promise<Set<string>> {
  const rows = await query<{ owner_id: string }>("SELECT owner_id FROM spaces WHERE kind = 'personal' AND owner_id IS NOT NULL");
  return new Set(rows.map(row => row.owner_id));
}

/** The kind and owner of every space, by slug. */
export async function spaceKinds(): Promise<Map<string, { kind: SpaceKind; ownerId: string | null }>> {
  const rows = await query<{ slug: string; kind: SpaceKind; owner_id: string | null }>('SELECT slug, kind, owner_id FROM spaces');
  return new Map(rows.map(row => [row.slug, { kind: row.kind, ownerId: row.owner_id }]));
}

/** Whether a space is someone's personal space. */
export async function isPersonalSpace(space: string): Promise<boolean> {
  const row = await queryOne<{ personal: boolean }>("SELECT kind = 'personal' AS personal FROM spaces WHERE slug = $1", [space]);
  return row?.personal ?? false;
}


/** Direct (non-collab) write of a doc's body. Also used by collab.ts's debounced/flush write-back. `overrideIcon`/`overrideCover` come from a defensively-parsed frontmatter block in the submitted markdown (splitLeadingFrontmatter) — undefined means "keep whatever was already there". */
/**
 * Resolves a PUT's explicit icon/cover field against the current value:
 * undefined (field absent from the request body) -> preserve current;
 * null (field present, explicitly null) -> clear; string -> set. Exported
 * for collab.ts's applyMarkdownUpdate (live-doc PUT path), which needs the
 * identical three-way resolution before persisting via setDocIconCover.
 */
export function resolveIconCoverOverride(override: string | null | undefined, current: string | undefined): string | undefined {
  if (override === undefined) return current;
  return override ?? undefined; // null -> undefined (clear); string -> itself (set)
}

export async function writeDocBody(id: string, markdown: string, overrideIcon?: string | null, overrideCover?: string | null, block?: string): Promise<SavedPageMeta> {
  return (await writeDocBodyIfChanged(id, markdown, overrideIcon, overrideCover, block)).meta;
}

export async function rewriteDocFrontmatter(
  id: string,
  rewrite: (raw: string, entry: PageIndexEntry, db: Db) => string | null | Promise<string | null>,
): Promise<{ entry: PageIndexEntry; written: boolean }> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'doc') throw badRequest('page is not a document');
  // A property edit is a body write (rule 19): the committed whole-file text is
  // rewritten in place, rev and an explicit version commit with it (rule 6).
  const result = await content.writePageContent('own', id, async (row, db) => {
    const next = await rewrite(row.body, entry, db);
    if (next === null || next === row.body) return { body: row.body, skip: true };
    return { body: next, version: true };
  });
  if (result.status !== 'committed') return { entry, written: false };
  return { entry: await requireEntry(id), written: true };
}

/**
 * rewriteDocFrontmatter's twin for a data table / form (15.10.2026, the
 * properties panel): `rewrite` gets the file as it is on disk NOW (under the
 * same per-page file lock writeTableDoc / writeFormDoc take, so a table save
 * and a properties save never interleave) and returns the new text, or null
 * to leave it. Only the page's own keys may change — the caller
 * (properties.ts) edits them with writeFrontmatterKeys, every reserved byte
 * kept. The page's index row is stamped; its properties are re-indexed by the caller.
 */
export async function rewriteTableFormFrontmatter(
  id: string,
  rewrite: (raw: string, entry: PageIndexEntry, db: Db) => string | null | Promise<string | null>,
): Promise<{ entry: PageIndexEntry; written: boolean }> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'table' && entry.kind !== 'form') throw badRequest('page is not a data table or a form');
  // A property edit is a body write (rule 19): the committed whole-file text is
  // rewritten in place, rev and an explicit version commit with it (rule 6).
  const result = await content.writePageContent('own', id, async (row, db) => {
    const next = await rewrite(row.body, entry, db);
    if (next === null || next === row.body) return { body: row.body, skip: true };
    return { body: next, version: true };
  });
  if (result.status !== 'committed') return { entry, written: false };
  return { entry: await requireEntry(id), written: true };
}

/**
 * writeDocBody, telling whether the file was written. A body that is already
 * what the file says (line endings and the final newline aside) with no Sotai
 * key to change writes nothing at all — and leaves the index row as it is.
 * That is every collab room closing on a page nobody edited: y-websocket
 * flushes the room's writer when its last tab leaves (collab.ts writeState),
 * and merely opening a page used to rewrite its file and commit it.
 */
export async function writeDocBodyIfChanged(
  id: string,
  markdown: string,
  overrideIcon?: string | null,
  overrideCover?: string | null,
  block?: string,
): Promise<{ meta: SavedPageMeta; written: boolean }> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'doc') throw badRequest('page is not a document');
  // A structural write (a create's starter text) joins its transaction; a save opens its own.
  const result = await content.writePageContent(content.callerWriteScope(), id, (row) => {
    // Stored front matter that is not YAML stays byte for byte under a body-only save (mergeFrontmatter keeps it).
    // A save that sends its own block (the whole file, as Source mode does) replaces it.
    const current = readSotaiKeys(row.body);
    const base = current === undefined && block !== undefined ? block : row.body;
    const keys = current ?? (block !== undefined ? currentSotaiKeys(block) : {});
    const icon = resolveIconCoverOverride(overrideIcon, keys.icon);
    const cover = resolveIconCoverOverride(overrideCover, keys.cover);
    const body = mergeFrontmatter(base, { id: entry.id, ...keys, icon, cover }, markdown);
    if (row.body === body && docYDocHasText(row.ydoc, markdown)) return { body, skip: true };
    return { body, ydoc: replaceDocText(row.ydoc, markdown), version: true };
  });
  return { meta: await savedMeta(id, toPageMeta(entry)), written: result.status === 'committed' };
}


export {
  setDocIconCover, setDocOrder, setBoardOrder, setBoardIcon, setTableOrder, setTableIcon, setFormOrder, setFormIcon,
  setBinaryPageOrder, setBinaryPageIcon,
} from './content/pageOrderIcon.js';


export async function writeBoardSvg(id: string, svg: string, force = false): Promise<SavedPageMeta> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'board') throw badRequest('page is not a board');


  await content.writePageContent('own', id, async (row) => {
    const current = row.body;
    const currentElements = excalidrawLiveElementCount(current);
    const nextElements = excalidrawLiveElementCount(svg);
    if (
      !force &&
      ((currentElements !== null && currentElements > 0 && (nextElements === null || nextElements === 0)) ||
        (!hasExcalidrawScenePayload(svg) && hasExcalidrawScenePayload(current)))
    ) {
      throw badRequest('empty scene over a non-empty board; reload the board');
    }
    // Always force the canonical id, regardless of what the client's svg embeds
    // — and re-stamp the explicit order/title/icon, none of which excalidraw's
    // own export ever carries.
    const { title, icon } = splitBoardHeader(current);
    const body = withBoardHeader(svg, entry.id, splitBoardHeader(row.body).order, title, icon);
    const { boardSnapshotForSvg } = await import('./collab.js');
    return { body, ydoc: boardSnapshotForSvg(row.ydoc, svg), version: true };
  });
  return savedMeta(id, toPageMeta(entry));
}

export async function readFreshDocBody(id: string): Promise<string> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'doc') throw badRequest('page is not a document');
  return splitStoredFile(await readCommittedBody(id)).body;
}

export async function readBoardSvg(id: string): Promise<string> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'board') throw badRequest('page is not a board');
  return readCommittedBody(id);
}


export function composeTableFile(doc: TableDoc, entry: Pick<PageIndexEntry, 'explicitOrder' | 'icon'>, prev: string | undefined): string {
  const fields = prev === undefined ? { order: entry.explicitOrder, icon: entry.icon } : currentSotaiKeys(prev);
  return withTablePageFields(serializeTableFile(doc), fields.order, fields.icon, prev);
}

export async function readFreshTableDoc(id: string): Promise<TableDoc> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'table') throw badRequest('page is not a data table');
  const parsed = parseTableFile(await readCommittedBody(id));
  if (isTableParseError(parsed)) throw badRequest(`table file is invalid: ${parsed.message}`);
  return parsed;
}


export async function writeTableDoc(id: string, doc: TableDoc): Promise<SavedPageMeta> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'table') throw badRequest('page is not a data table');
  await content.writePageContent('own', id, async (row) => {
    const body = composeTableFile(doc, entry, row.body);
    const { tableSnapshotFor } = await import('./collab.js');
    return { body, ydoc: tableSnapshotFor(row.ydoc, doc), version: true };
  });
  return savedMeta(id, toPageMeta(entry));
}


/**
 * Renames a board — this round's fix for the link-breaking bug the old
 * `renameBoardFile` had: that version translit'd the new title into a slug
 * and `fs.rename`d the file to match, so changing a board's TITLE silently
 * changed its URL and broke every existing link to it. A board is now
 * doc-shaped instead: the title lives in the `sotai-title` header comment
 * (splitBoardHeader/renderBoardHeader), and the file — its slug — is never
 * touched here. To change a board's actual filename/slug on purpose, use the
 * dedicated POST /api/pages/:id/slug (storage.renamePageSlug), which already
 * handles boards (keeps `.excalidraw.svg`, rewrites incoming links) exactly
 * like it does docs and tables.
 */
export async function setBoardTitle(id: string, title: string): Promise<SavedPageMeta> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'board') throw badRequest('page is not a board');
  const clean = title.trim();
  // The title lives in the board header, i.e. in the body (rule 19).
  await content.writePageContent(content.callerWriteScope(), id, (row) => {
    const { icon } = splitBoardHeader(row.body);
    return { body: withBoardHeader(row.body, entry.id, splitBoardHeader(row.body).order, clean, icon), version: true };
  });
  return savedMeta(id, toPageMeta(entry));
}

// ---------------------------------------------------------------------------
// Round FORMS — a form has no live collab room (no Y.Doc wiring in
// collab.ts): its OWN definition is small enough that a direct-file
// read/write, single-editor-at-a-time, is the whole story (owner brief:
// "keep it plain and small"). Row SUBMISSION is the part that has to go
// through the live document (server/forms/service.ts -> server/tables/
// service.ts#insertRows) — see that module for why.
// ---------------------------------------------------------------------------

/** The form's whole file, unparsed — GET /api/pages/:id's (and the share route's) `markdown` field, same role tables.readTableMarkdown plays for a table. The web side parses it with shared/forms/codec.ts. */
export async function readFreshFormRaw(id: string): Promise<string> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'form') throw badRequest('page is not a form');
  return readCommittedBody(id);
}

/** Reads and PARSES a form page's current file. Throws (not a FormParseError return) — same "every caller needs a real doc" reasoning as readFreshTableDoc. */
export async function readFreshFormDoc(id: string): Promise<FormDoc> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'form') throw badRequest('page is not a form');
  const parsed = parseFormFile(await readCommittedBody(id));
  if (isFormParseError(parsed)) throw badRequest(`form file is invalid: ${parsed.message}`);
  return parsed;
}

/**
 * Direct (always — there is no collab room for a form) write of a form's
 * full definition. `id`/`table` are always re-stamped from the CURRENT
 * entry/file rather than trusted from `doc` — a PUT from a stale client
 * tab must never be able to repoint a form at a different table or forge
 * its id.
 */
export async function writeFormDoc(
  id: string,
  doc: Omit<FormDoc, 'meta' | 'table'>,
  opts: {
    /** Runs under the file lock with the file as it is on disk now, before anything is written; throwing refuses the write (an etag check: forms/service.ts). */
    beforeWrite?: (currentRaw: string) => void;
  } = {},
): Promise<SavedPageMeta> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'form') throw badRequest('page is not a form');
  let next: FormDoc | undefined;
  await content.writePageContent('own', id, (row) => {
    const prev = row.body;
    opts.beforeWrite?.(prev);
    const current = parseFormFile(prev);
    if (isFormParseError(current)) throw badRequest(`form file is invalid: ${current.message}`);
    next = { ...doc, meta: current.meta, table: current.table };
    const body = withTablePageFields(serializeFormFile(next), currentSotaiKeys(prev).order, currentSotaiKeys(prev).icon, prev);
    if (row.body === body) return { body, skip: true };
    return { body, version: true };
  });
  return savedMeta(id, toPageMeta(entry));
}

/**
 * The ONE writer of `table:` after pairing — every other form write path
 * (writeFormDoc above) deliberately treats it as immutable, re-reading it
 * off disk rather than accepting whatever a caller passes. This exists
 * solely for resolvePairedTableEntry's stale-path self-heal: once the pair
 * has been found by its actual tree position, this re-stamps the form file
 * with that fresh path so the NEXT resolution takes the fast, exact-path
 * lookup again instead of walking the tree every time. Best-effort by
 * design — a write failure here must never fail resolution, since the
 * caller already has the table it needs regardless of whether this
 * persists; callers should swallow rather than propagate. Title/plain_text
 * in pages_index are untouched: `table` isn't indexed there.
 */
export async function healFormTablePath(id: string, freshTableRelPath: string): Promise<void> {
  const entry = await requireEntry(id);
  if (entry.kind !== 'form') return;
  await content.writePageContent(content.callerWriteScope(), id, (row) => {
    const current = parseFormFile(row.body);
    if (isFormParseError(current) || current.table === freshTableRelPath) return { body: row.body, skip: true };
    const next: FormDoc = { ...current, table: freshTableRelPath };
    return { body: withTablePageFields(serializeFormFile(next), currentSotaiKeys(row.body).order, currentSotaiKeys(row.body).icon, row.body) };
  });
}


/**
 * "Create a form" on an existing table page (spec: "From an existing table
 * page: an action that writes a `X.form.md` with fields derived from its
 * columns"). The table itself is never modified here — pairing is
 * one-directional at creation time; the two files only stay associated
 * through the form's own `table` frontmatter field afterwards.
 *
 * Nesting (owner decision, post-merge fix): opposite direction from
 * createPage's 'form' branch — here the TABLE already exists, so the NEW
 * form becomes the table's own CHILD page, living in the `<tableSlug>/`
 * directory next to the table file (same "same-named sibling directory"
 * convention, see that branch's own comment for the general shape).
 */
export async function createFormFromTable(tableId: string): Promise<PageMeta> {
  const tableEntry = await requireEntry(tableId);
  if (tableEntry.kind !== 'table') throw badRequest('page is not a data table');
  const table = await readFreshTableDoc(tableId);

  const id = ulid();
  const tableStem = relPathStem(tableEntry.relPath, 'table');
  const formParentPath = tableEntry.dirPath ? `${tableEntry.dirPath}/${tableStem}` : tableStem;
  const relPath = await uniqueRelPath(tableEntry.space, formParentPath, translitSlug(tableEntry.title), '.form.md');
  const doc: FormDoc = {
    meta: { id, version: 1 },
    table: tableEntry.relPath,
    title: tableEntry.title,
    public: false,
    fields: deriveFieldsFromColumns(table.columns),
    body: '',
  };

  const text = serializeFormFile(doc);
  await indexNewTextPages(tableEntry.space, [{ id, relPath, text, title: tableEntry.title }]);
  const entry = await getEntry(id);
  if (!entry) throw new Error('internal: form created but not indexed');
  return toPageMeta(entry);
}

/** What a move produced — the rename result plus the directories that moved wholesale (for rebasing links into non-page files inside them) and the pages holding asset links into them. */
export interface PageMoveResult extends SlugRenameResult {
  movedDirs: Array<{ from: string; to: string }>;
  /** Ids of docs whose non-page links (images, files) point INTO a moved directory, captured before the move like `SlugRenameMove.backlinks`. May include moved docs themselves. */
  assetLinkSources: string[];
}

export async function movePage(id: string, toParentPathRaw: string): Promise<PageMeta> {
  return (await movePageTracked(id, toParentPathRaw)).meta;
}

/** movePage plus the bookkeeping collab.movePage needs to fix links (see PageMoveResult); `moved` is empty when the page is already at the destination. */
export async function movePageTracked(id: string, toParentPathRaw: string): Promise<PageMoveResult> {
  return authorizationTransaction(async () => {
    const entry = await requireEntry(id);
    const parent = normalizeDirParam(toParentPathRaw);
    return relocatePage(entry, path.posix.join(parent, path.posix.basename(entry.relPath)));
  });
}

async function relocatePage(entry: PageIndexEntry, newPath: string): Promise<PageMoveResult> {
  const space = entry.space, id = entry.id;
  if (entry.relPath === newPath) return { meta: toPageMeta(entry), moved: [], movedDirs: [], assetLinkSources: [] };
  const from = path.posix.join(entry.dirPath, relPathStem(entry.relPath, entry.kind));
  const to = path.posix.join(posixParent(newPath), relPathStem(newPath, entry.kind));
  if (newPath.startsWith(from + '/')) throw badRequest('cannot move a page into its own subtree');
  if (await pagePathOccupied(space,newPath) || await pageDirOccupied(space,to)) throw conflict('a page already exists at the destination');
  const descendants = (await listEntries(space)).filter(e => e.id !== id && e.relPath.startsWith(from + '/'));
  const moved: SlugRenameMove[] = [];
  for (const page of [entry,...descendants]) {
    moved.push({ id: page.id, oldRelPath: page.relPath, newRelPath: page.id === id ? newPath : to + page.relPath.slice(from.length), backlinks: await links.getBacklinks(page.id) });
  }
  const assetLinkSources = await links.getAssetLinkSources(space, from);
  await moveContentPaths(moved.map(m => ({ pageId:m.id, space, path:m.newRelPath })));
  await moveTreeFiles(space,space,from,to);
  await recordRenamedPaths(space,moved,from,to);
  return { meta:toPageMeta(await requireEntry(id)), moved, movedDirs:[{from,to}], assetLinkSources };
}


function rewritePageText(
  space: string,
  abs: string,
  kind: PageKind,
  newId: string,
  opts: { keepOrder: boolean; raw: string },
): string | undefined {
  const raw = opts.raw;
  if (kind === 'doc') {
    // Front matter that is not YAML has no readable keys and is copied byte for byte (mergeFrontmatter).
    const { order, status, icon, cover } = currentSotaiKeys(raw);
    return mergeFrontmatter(raw, { id: newId, order: opts.keepOrder ? order : undefined, status, icon, cover }, splitStoredFile(raw).body);
  }
  if (kind === 'table') {
    const { order: kept, icon } = currentSotaiKeys(raw);
    const order = opts.keepOrder ? kept : undefined;
    const parsedTable = parseTableFile(raw);
    if (isTableParseError(parsedTable)) throw badRequest(`cannot copy an invalid data table: ${parsedTable.message}`);
    return withTablePageFields(serializeTableFile({ ...parsedTable, meta: { ...parsedTable.meta, id: newId } }), order, icon, raw);
  }
  if (kind === 'form') {
    // Round FORMS: re-stamp the id only, same shape as 'table' above — the
    // `table:` reference is left exactly as it was in the source.
    const { order: kept, icon } = currentSotaiKeys(raw);
    const order = opts.keepOrder ? kept : undefined;
    const parsedForm = parseFormFile(raw);
    if (isFormParseError(parsedForm)) throw badRequest(`cannot copy an invalid form: ${parsedForm.message}`);
    return withTablePageFields(serializeFormFile({ ...parsedForm, meta: { ...parsedForm.meta, id: newId } }), order, icon, raw);
  }
  if (kind === 'pdf' || kind === 'office' || kind === 'base' || kind === 'artifact') {

    return undefined;
  }
  if (opts.keepOrder) return withBoardId(raw, newId);
  const { title, icon } = splitBoardHeader(raw);
  return withBoardHeader(raw, newId, undefined, title, icon);
}

/** A copy excludes unreadable source content. Its fresh nodes use current destination grants. */
export interface CopyScope {
  /** Pages of the SOURCE space the caller cannot open. */
  hiddenPageIds: ReadonlySet<string>;
  /** Space-relative paths of the source space's non-page files that only hidden pages use. */
  privateFiles: ReadonlySet<string>;
  /** Leave the source space's `.agent` folder out entirely. */
  skipAgentFolder: boolean;
}


export async function copyPage(id: string, toSpace: string, toParentPathRaw: string, liveContent?: string, includeChildren = true, scope?: CopyScope): Promise<PageMeta> {
  return authorizationTransaction(async () => {
    const source = await requireEntry(id);
    if (scope?.hiddenPageIds.has(id)) throw forbidden('this page is not available to you');
    if (!(await spaceExists(toSpace))) throw notFound('space');
    const parent = normalizeDirParam(toParentPathRaw);
    const oldDir = path.posix.join(source.dirPath,relPathStem(source.relPath,source.kind));
    if (source.space === toSpace && (parent === oldDir || parent.startsWith(oldDir + '/'))) throw badRequest('cannot copy a page into its own subtree');
    const ext = path.posix.basename(source.relPath).slice(relPathStem(source.relPath,source.kind).length);
    const rel = await uniqueRelPath(toSpace,parent,translitSlug(copyStemFor(source)),ext);
    const newDir = path.posix.join(parent,relPathStem(rel,source.kind));
    const entries = await listEntries(source.space);
    const hiddenDirs = entries.filter(e => scope?.hiddenPageIds.has(e.id)).map(e => path.posix.join(e.dirPath,relPathStem(e.relPath,e.kind)));
    const excluded = (p: string) => hiddenDirs.some(d => p.startsWith(d+'/')) || p.split('/').some((part,i)=>part.startsWith('.') && !(i===0 && part===AGENT_FOLDER && scope?.skipAgentFolder===false));
    const children = includeChildren ? entries.filter(e => e.id !== id && e.relPath.startsWith(oldDir+'/') && !scope?.hiddenPageIds.has(e.id) && !excluded(e.relPath)) : [];
    let rootId = '';
    const db = transactionDb();
    noteSpaceChange(toSpace);
    for (const entry of [source,...children]) {
      const row = await readCopyContent(entry);
      const copyId = ulid(), root = entry.id === id;
      if (root) rootId = copyId;
      const copyPath = root ? rel : newDir+entry.relPath.slice(oldDir.length);
      // With no open room, a snapshot that holds unsaved room edits is the page's content (content/snapshotBody.ts).
      const stored = row.ydoc_ahead && row.ydoc ? (await import('./content/snapshotBody.js')).snapshotBody(entry,row.body,row.ydoc) : row.body;
      const raw = root && liveContent !== undefined ? (entry.kind === 'doc' ? mergeFrontmatter(row.body,currentSotaiKeys(row.body),liveContent) : liveContent) : stored;
      const body = row.blob_sha256 ? row.body : rewritePageText(toSpace,copyPath,entry.kind,copyId,{keepOrder:!root,raw}) ?? raw;
      await insertIdentityRow(db,{id:copyId,space:toSpace,path:copyPath,kind:entry.kind,title:pathDerivedTitle(entry.kind,copyPath) ?? entry.title,isIndex:entry.isIndex,order:root?undefined:entry.explicitOrder,icon:entry.icon,fileMtime:row.blob_sha256 || row.artifact_sha256 ? new Date() : undefined});
      await insertCopyContent(db, copyId, toSpace, copyPath, body, row);
      await content.insertVersion(db,copyId,1,body);
      noteContentCommit(copyId);
      if (entry.kind === 'pdf') queueOcrAfterCommit(copyId);
    }
    if (includeChildren) {
      const files = await query<{path:string;size:string;sha256:string;mtime:Date}>('SELECT path,size,sha256,mtime FROM space_files WHERE space_slug=$1 AND NOT deleted AND starts_with(path,$2) FOR UPDATE',[source.space,oldDir+'/']);
      for (const file of files) {
        if (scope?.privateFiles.has(file.path) || excluded(file.path)) continue;
        const dest = newDir+file.path.slice(oldDir.length);
        await query('INSERT INTO space_files(space_slug,path,size,sha256,mtime) VALUES($1,$2,$3,$4,$5)',[toSpace,dest,file.size,file.sha256,file.mtime]);
      }
    }
    return toPageMeta(await requireEntry(rootId));
  });
}

/**
 * "Duplicate" (the owner, 01.10.2026): the page copied NEXT TO ITSELF, its
 * whole subtree along with it — `copyPage` with nothing left to choose. The
 * parent is the directory the page is listed in: its own directory for a leaf
 * `X.md`, the one above for a directory-index page (whose own directory IS the
 * page).
 *
 * `title`, when given, becomes the title of the copy's root page — two rows
 * with the same name side by side would be indistinguishable, so the caller
 * (who knows the reader's language) names it "X (copy)". Children keep their
 * titles. A file page (pdf/office) has no title apart from its filename, and
 * `copyPage` has already given that a unique name.
 */
/** The directory a duplicate of `entry` lands in — the one `entry` itself is listed in. */
export function duplicateParentPath(entry: PageIndexEntry): string {
  return entry.dirPath;
}

export async function duplicatePage(id: string, liveContent?: string, title?: string, scope?: CopyScope): Promise<PageMeta> {
  const source = await requireEntry(id);
  const copied = await copyPage(id, source.space, duplicateParentPath(source), liveContent, true, scope);
  const clean = title?.trim();
  if (!clean || clean === copied.title) return copied;
  if (copied.kind === 'doc') await renameDocDirect(copied.id, clean);
  else if (copied.kind === 'table') await renameTableFile(copied.id, clean);
  // The form alone: its `table:` reference still names the ORIGINAL's table
  // (see copyPage), which must not be renamed after a copy of its form.
  else if (copied.kind === 'form') await renameFormDirect(copied.id, clean);
  else if (copied.kind === 'board') await setBoardTitle(copied.id, clean);
  else return copied;
  // Inside a create's transaction the index follows after COMMIT; the title it derives is the one just written.
  return { ...toPageMeta(await requireEntry(copied.id)), title: clean };
}


export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
export const MAX_SLUG_LENGTH = 64;

export interface SlugRenameMove {
  id: string;
  oldRelPath: string;
  newRelPath: string;

  backlinks: PageMeta[];
}
export interface SlugRenameResult {
  meta: PageMeta;
  /**
   * Every (old relPath -> new relPath) pair this rename actually produced —
   * just the one page for a leaf rename, or the index page PLUS every page
   * nested under it for a directory rename (its whole subtree moves
   * together). Empty when the requested slug was already the current one
   * (a no-op). Ids never change; only paths do — callers use this to find
   * and fix up every INCOMING link across the space.
   */
  moved: SlugRenameMove[];
}

/** Validates a slug in isolation — exported so the route's own zod schema and this function's authoritative check share one definition. */
export function validateSlug(rawSlug: string): string {
  const slug = rawSlug.trim();
  if (!SLUG_PATTERN.test(slug) || slug.length > MAX_SLUG_LENGTH) {
    throw badRequest(`slug must match ${SLUG_PATTERN.source} and be at most ${MAX_SLUG_LENGTH} characters`);
  }
  return slug;
}


export function isFreeNameKind(kind: PageKind): boolean {
  return kind === 'base';
}

/** What no file name may hold (Obsidian's own rule for a file name) plus control characters. */
const FILE_NAME_FORBIDDEN_RE = /[/\\:*?"<>|\u0000-\u001f\u007f]/;
/** The longest name (bytes, extension excluded) accepted — most filesystems stop at 255 for the whole name. */
export const FILE_NAME_MAX_BYTES = 200;


export function normalizeFreeFileName(raw: string, ext: string): string {
  let stem = raw.normalize('NFC').trim();
  if (stem.toLowerCase().endsWith(ext.toLowerCase())) stem = stem.slice(0, -ext.length).trim();
  if (!stem) throw badRequest('the name must not be empty');
  if (stem.startsWith('.')) throw badRequest('the name must not start with a dot');
  if (stem.endsWith('.')) throw badRequest('the name must not end with a dot');
  if (FILE_NAME_FORBIDDEN_RE.test(stem)) throw badRequest('the name must not contain / \\ : * ? " < > | or control characters');
  if (Buffer.byteLength(stem, 'utf8') > FILE_NAME_MAX_BYTES) throw badRequest(`the name is too long (at most ${FILE_NAME_MAX_BYTES} bytes)`);
  return stem;
}

export async function renamePageSlug(id: string, rawSlug: string): Promise<PageMoveResult> {
  return authorizationTransaction(async () => {
    const entry = await requireEntry(id);
    const stem = relPathStem(entry.relPath,entry.kind);
    const ext = path.posix.basename(entry.relPath).slice(stem.length);
    const slug = isFreeNameKind(entry.kind) ? normalizeFreeFileName(rawSlug,ext) : validateSlug(rawSlug);
    return relocatePage(entry,path.posix.join(entry.dirPath,slug+ext));
  });
}

// ---------------------------------------------------------------------------
// Deletion -> trash (trash round): deletePage has always MOVED the target
// into data/.trash rather than destroying it; since this round it also
// records what it moved in `trash_items` (db/migrations/018) so the trash
// UI (server/trash/*) can list and restore it.
// ---------------------------------------------------------------------------

export interface TrashAuthority { readers: string[]; managers: string[]; policy: TrashPolicy[] }
export interface TrashPagePayload extends Partial<TrashAuthority> {
  v: 1;
  pages?: PageIndexEntry[];
  settings?: Array<{ name: string; content: string }>;
  ids?: TrashIdEntry[];
  props?: Array<{ path: string; content: string }>;
}

/** One page of a trash item whose id is not stored in its file, with its space-relative path at deletion time. */
export interface TrashIdEntry {
  pageId: string;
  relPath: string;
}

/** trash_items.payload for kind='space' — everything the `DELETE FROM spaces` cascade destroys that files alone can't bring back. Read back by server/trash/service.ts's space restore. */
export interface TrashSpaceSnapshot extends TrashPagePayload {
  name: string;
  visibility: string;
  assetMode: string;
  /** Migration 041; absent in snapshots taken before it. */
  /** Public-site publish settings (migration 038; indexing/primaryHost: migration 040); absent in snapshots taken before it. */
  publicSettings?: {
    subdomain: string | null;
    domain: string | null;
    allowDownload: boolean;
    allowAssistant: boolean;
    indexing?: boolean;
    primaryHost?: string;
  };

}

interface TrashRecord {
  spaceSlug: string;
  pageId: string;
  kind: 'doc' | 'board' | 'table' | 'pdf' | 'office' | 'form' | 'base' | 'artifact' | 'folder' | 'space';
  origPath: string;
  title: string;
  trashPath: string;
  childrenCount: number;
  payload: TrashSpaceSnapshot | TrashPagePayload | null;
}

/**
 * How many OTHER pages ride along when `target` is moved to trash —
 * pages_index rows under the subtree. `dirPath` is a directory: for an index
 * entry (or the whole space, dirPath=null/'') that directory's own row
 * (`dirPath/index.md`) is among the matched rows and must be excluded
 * (`selfIncluded` true, the default). For a shape-(2) page's sibling
 * children directory the leaf page itself (`X.md`) never matches the
 * `dirPath/`-prefix filter in the first place — nothing to exclude, so the
 * caller passes `selfIncluded: false`.
 */


async function buildSpaceSnapshot(space: string): Promise<TrashSpaceSnapshot | null> {
  const row = await queryOne<{
    name: string;
      visibility: string;
    asset_mode: string;
    public_subdomain: string | null;
    public_domain: string | null;
    public_allow_download: boolean;
    public_allow_assistant: boolean;
    public_indexing: boolean;
    public_primary_host: string;
  }>(
    'SELECT name, visibility, asset_mode, public_subdomain, public_domain, public_allow_download, public_allow_assistant, public_indexing, public_primary_host FROM spaces WHERE slug = $1',
    [space],
  );
  if (!row) return null;
  return {
    v: 1,
    name: row.name,
    visibility: row.visibility ?? 'private',
    assetMode: row.asset_mode ?? 'store',
    publicSettings: {
      subdomain: row.public_subdomain,
      domain: row.public_domain,
      allowDownload: row.public_allow_download,
      allowAssistant: row.public_allow_assistant,
      indexing: row.public_indexing,
      primaryHost: row.public_primary_host,
    },
  };
}


/** Trash a page and its descendants in one authorization transaction. */
export async function deletePage(id: string, deletedBy: string | null = null, authority?: TrashAuthority): Promise<void> {
  await authorizationTransaction(async () => {
    const entry = await requireEntry(id);
    const dir = path.posix.join(entry.dirPath,relPathStem(entry.relPath,entry.kind));
    const pages = (await listEntries(entry.space)).filter(p=>p.id===id || p.relPath.startsWith(dir+'/'));
    await trashRows({space:entry.space,pageId:id,kind:entry.kind,path:entry.relPath,title:entry.title,userId:deletedBy,pages,filePrefix:dir+'/',payload:{v:1,...authority}});
  });
}


/** Trash all content, attachments and settings, then remove the space row. */
export async function deleteSpace(space: string, deletedBy: string | null = null, authority?: TrashAuthority): Promise<void> {
  await authorizationTransaction(async () => {
    const snapshot = await buildSpaceSnapshot(space);
    if (!snapshot) throw notFound('space');
    const settings = await query<{name:string;content:string}>('SELECT name,content FROM space_settings WHERE space_slug=$1',[space]);
    await trashRows({space,pageId:space,kind:'space',path:'',title:snapshot.name,userId:deletedBy,pages:await listEntries(space),filePrefix:'',payload:{...snapshot,...authority,settings}});
    await query('DELETE FROM spaces WHERE slug=$1',[space]);
  });
}

export async function resolve(space: string, rawPath: string): Promise<PageMeta> {
  if (!(await spaceExists(space))) throw notFound('space');
  const normalized = normalizeResolvePath(rawPath);
  const found = await resolveNormalized(space, normalized);
  if (found) return found;

  for (const candidate of links.tolerantLinkPaths(normalized)) {
    const hit = await resolveNormalized(space, candidate);
    if (hit) return hit;
  }
  throw notFound('page');
}

async function resolveNormalized(space: string, normalized: string): Promise<PageMeta | undefined> {
  const direct = await queryOne<PagesIndexRow>('SELECT * FROM pages_index WHERE space_slug = $1 AND path = $2', [space, normalized]);
  if (direct) return toPageMeta(rowToEntry(direct));
  const indexPath = normalized ? `${normalized}/index.md` : 'index.md';
  const asIndex = await queryOne<PagesIndexRow>('SELECT * FROM pages_index WHERE space_slug = $1 AND path = $2', [space, indexPath]);
  if (asIndex) return toPageMeta(rowToEntry(asIndex));
  const readmePath = normalized ? `${normalized}/README.md` : 'README.md';
  const asReadme = await queryOne<PagesIndexRow>('SELECT * FROM pages_index WHERE space_slug = $1 AND path = $2', [space, readmePath]);
  if (asReadme) return toPageMeta(rowToEntry(asReadme));
  // Same-named page parent: `X.md` + `X/`. getTree/getSubtree represent the
  // directory as X.md's children, so resolving the ancestor directory `X`
  // must lead back to that real page rather than a synthetic folder route.
  // Only an unambiguous match is accepted; externally-created collisions
  // keep the directory fallback instead of choosing an arbitrary page kind.
  const pairedPaths = [`${normalized}.md`, `${normalized}.table.md`, `${normalized}.form.md`, `${normalized}.excalidraw.svg`];
  const pairedRows = await query<PagesIndexRow>(
    'SELECT * FROM pages_index WHERE space_slug = $1 AND path = ANY($2::text[])',
    [space, pairedPaths],
  );
  if (pairedRows.length === 1) return toPageMeta(rowToEntry(pairedRows[0]));

  if (normalized === 'index.md' || normalized.endsWith('/index.md')) {
    const dir = normalized.slice(0, -'index.md'.length);
    const siblingReadme = `${dir}README.md`;
    const asSiblingReadme = await queryOne<PagesIndexRow>(
      'SELECT * FROM pages_index WHERE space_slug = $1 AND path = $2',
      [space, siblingReadme],
    );
    if (asSiblingReadme) return toPageMeta(rowToEntry(asSiblingReadme));
  }
  return undefined;
}


// ---------------------------------------------------------------------------
// Page index accessors
// ---------------------------------------------------------------------------
