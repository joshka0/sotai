import { restoreRows } from './restoreRows.js';
import * as authorization from '../authorization/store.js';
import { actorFor } from '../authorization/identity.js';
import { admitIndexedTree, registerSpace, registerFolder } from '../authorization/registration.js';
import { sourcePolicy, applyRestoredPolicy } from '../authorization/restoredPolicy.js';
/** Trash metadata requires historical read and current administration.
 * Restores register fresh nodes and replay their source restrictions and grants.
 */
import * as path from 'node:path';
import type { PageKind, TrashItemInfo, TrashKind, TrashListResponse, TrashRestoreResponse, User } from '../../shared/contracts.js';
import { officeFormat } from '../../shared/contracts.js';
import * as storage from '../storage.js';
import type { TrashPagePayload, TrashSpaceSnapshot } from '../storage.js';
import * as store from '../auth/store.js';
import * as collab from '../collab.js';
import { decodeScenePayload, extractScenePayload } from '../confluenceWhiteboard.js';
import { query, queryOne, withSavepoint } from '../db/pool.js';
import { withSpaceLock } from '../db/redis.js';
import { badRequest, conflict, forbidden, notFound } from '../errors.js';
import { canReadTrashedTarget } from './access.js';
import * as propsSidecar from '../propsSidecar.js';
import * as content from '../content/pageContent.js';
import { restoreTextPageItem, suffixedRel } from './restoreText.js';

const TRASH_KINDS: TrashKind[] = ['doc', 'board', 'table', 'pdf', 'office', 'form', 'base', 'artifact', 'folder', 'space'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TrashRow {
  id: string;
  space_slug: string;
  page_id: string;
  kind: TrashKind;
  orig_path: string;
  title: string;
  deleted_by: string | null;
  deleted_at: string;
  trash_path: string;
  children_count: number;
  /** kind='space': the full snapshot; any other kind: the page access rules the item carries (see ./access.ts); null when it carries none. */
  payload: (TrashPagePayload & Partial<TrashSpaceSnapshot>) | null;
}

interface TrashRowJoined extends TrashRow {
  deleted_by_name: string | null;
}


/** The leaf page kinds a shape-(2) sibling children directory can ride along with (see restorePageItem) — never 'folder' (that's the whole-directory shape, handled as a single unit already) or 'space'. */
const LEAF_TRASH_KINDS = new Set<TrashKind>(['doc', 'board', 'table', 'pdf', 'office', 'form', 'base', 'artifact']);

// ---------------------------------------------------------------------------
// Visibility scope
// ---------------------------------------------------------------------------

type TrashScope = 'all' | Set<string>;

async function trashScopeFor(user: User): Promise<TrashScope> {
  if (user.isAdmin) return 'all';
  const memberships = await store.spacesForUser(user.id);

  return new Set(
    Object.entries(memberships)
      .filter(([, role]) => role === 'admin')
      .map(([slug]) => slug),
  );
}

function rowVisible(row: TrashRow, user: User, scope: TrashScope): boolean {
  if (scope === 'all') return true;

  if (scope.has(row.space_slug)) return true;

  // A deleted SPACE has no space_members rows left to check against — the
  // snapshot is the only surviving record of who administered it.
  if (row.kind === 'space') {
    return (row.payload?.managers ?? []).includes(user.id);
  }

  return false;
}

async function requireVisibleRow(actor: User, id: string): Promise<TrashRow> {
  if (!UUID_RE.test(id)) throw notFound('trash item');
  const row = await queryOne<TrashRow>('SELECT * FROM trash_items WHERE id = $1', [id]);

  if (!row) throw notFound('trash item');
  const scope = await trashScopeFor(actor);

  if (!rowVisible(row, actor, scope) || !await canReadTrashedTarget(actor, row)) throw notFound('trash item');

  return row;
}

// ---------------------------------------------------------------------------
// Filesystem plumbing
// ---------------------------------------------------------------------------


/** After a restore/purge removed a node, prunes now-empty parent directories up to (never including) the trash root — keeps data/.trash from accumulating hollow <stamp>/<space>/ shells. */

async function purgeRows(row: TrashRow): Promise<void> {
  await authorization.transaction(async () => {
    await query('SELECT page_id FROM page_content WHERE trash_id=$1 FOR UPDATE',[row.id]);
    await query('DELETE FROM page_versions WHERE page_id IN (SELECT page_id FROM page_content WHERE trash_id=$1)',[row.id]);
    await query('DELETE FROM trash_items WHERE id=$1',[row.id]);
  });
}

// ---------------------------------------------------------------------------
// Retention: NO auto-purge by default (retention_days NULL); when a period
// is set, the purge is LAZY — it runs when the trash list is opened (spec
// item 6), never on a background timer.
// ---------------------------------------------------------------------------

export async function getTrashSettings(): Promise<{ retentionDays: number | null }> {
  const row = await queryOne<{ retention_days: number | null }>('SELECT retention_days FROM trash_settings WHERE id = 1');

  return { retentionDays: row?.retention_days ?? null };
}

export async function setTrashRetention(actor: User, retentionDays: number | null): Promise<{ retentionDays: number | null }> {
  if (!actor.isAdmin) throw forbidden('requires instance admin');
  await query(
    'INSERT INTO trash_settings (id, retention_days) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET retention_days = EXCLUDED.retention_days',
    [retentionDays],
  );

  return { retentionDays };
}

async function purgeExpiredLazily(): Promise<void> {
  const { retentionDays } = await getTrashSettings();

  if (retentionDays === null) return;
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const rows = await query<TrashRow>('SELECT * FROM trash_items WHERE deleted_at < $1', [cutoff]);

  for (const row of rows) {
    await purgeRows(row).catch((err) => {
      // eslint-disable-next-line no-console
      console.error(`[trash] lazy purge: failed to remove ${row.trash_path}:`, err);
    });
  }
}

// ---------------------------------------------------------------------------
// GET /api/trash
// ---------------------------------------------------------------------------

export interface TrashListFilters {
  space?: string;
  kind?: string;
  /** yyyy-mm-dd (inclusive start-of-day, UTC). */
  from?: string;
  /** yyyy-mm-dd (inclusive whole day, UTC). */
  to?: string;
  /** 1..500, default 100 — an out-of-range or non-integer value falls back to the default. */
  limit?: number;
  /** >=0, default 0 — a negative or non-integer value falls back to the default. */
  offset?: number;
}

/**
 * `canRead` false = the item is a restricted page the caller was never let
 * into (see access.ts canReadTrashedTarget): the list shows that something
 * was deleted, and by whom and when, but not what it was called or where it
 * lived (the path is made of the title).
 */
function rowToInfo(row: TrashRowJoined, canRead = true): TrashItemInfo {
  return {
    id: row.id,
    space: row.space_slug,
    pageId: row.page_id,
    kind: row.kind,
    origPath: canRead ? row.orig_path : '',
    title: canRead ? row.title : '',
    ...(canRead ? {} : { restricted: true }),
    deletedBy: row.deleted_by ? { id: row.deleted_by, name: row.deleted_by_name ?? '' } : null,
    deletedAt: new Date(row.deleted_at).toISOString(),
    childrenCount: row.children_count,
  };
}

function clampLimit(v: number | undefined): number {
  return Number.isInteger(v) && v! >= 1 && v! <= 500 ? v! : 100;
}

function clampOffset(v: number | undefined): number {
  return Number.isInteger(v) && v! >= 0 ? v! : 0;
}

export async function listTrash(actor: User, filters: TrashListFilters = {}): Promise<TrashListResponse> {
  await purgeExpiredLazily();
  const scope = await trashScopeFor(actor);

  const rows = await query<TrashRowJoined>(
    'SELECT t.*, u.name AS deleted_by_name FROM trash_items t LEFT JOIN users u ON u.id = t.deleted_by ORDER BY t.deleted_at DESC',
  );

  // Visible to the actor, BEFORE any of the filters below — `spaces` backs
  // the filter-by-space select itself, so it must list every space the
  // actor could filter to, not just the ones on the current page.
  const visibleRows: TrashRowJoined[] = [];

  for (const row of rows) if (rowVisible(row, actor, scope) && await canReadTrashedTarget(actor, row)) visibleRows.push(row);
  const spaces = Array.from(new Set(visibleRows.map((row) => row.space_slug))).sort();

  const kindFilter = TRASH_KINDS.includes(filters.kind as TrashKind) ? (filters.kind as TrashKind) : undefined;
  const fromTs = filters.from ? Date.parse(filters.from) : Number.NaN;
  const toTs = filters.to ? Date.parse(filters.to) + 24 * 60 * 60 * 1000 : Number.NaN; // inclusive whole "to" day

  const filtered = visibleRows
    .filter((row) => !filters.space || row.space_slug === filters.space)
    .filter((row) => !kindFilter || row.kind === kindFilter)
    .filter((row) => {
      const ts = new Date(row.deleted_at).getTime();

      if (!Number.isNaN(fromTs) && ts < fromTs) return false;

      if (!Number.isNaN(toTs) && ts >= toTs) return false;

      return true;
    });

  const limit = clampLimit(filters.limit);
  const offset = clampOffset(filters.offset);
  const items: TrashItemInfo[] = [];

  for (const row of filtered.slice(offset, offset + limit)) items.push(rowToInfo(row, await canReadTrashedTarget(actor, row)));

  return { items, total: filtered.length, spaces };
}

// ---------------------------------------------------------------------------
// POST /api/trash/:id/restore
// ---------------------------------------------------------------------------

/** Page-file extensions, longest-suffix first — `.table.md` must be stripped whole before plain `.md` gets a chance (same trap storage.titleFallback documents). */


/**
 * Where a file of the trashed item lives after the restore, from where it
 * lived when it was deleted: the item's own file, and what is below it (the
 * directory of a folder item; the same-named children directory of a leaf).
 * The restore may land under a `-restored` name, so paths cannot be compared
 * as they were; ids are the first match, this is the fallback for a file that
 * has no id of its own (pdf/office).
 */


async function restorePageItem(actor: User, row: TrashRow): Promise<TrashRestoreResponse> {
  return restoreTextPageItem(actor,row);
}

/** Writes back the property sidecars a trash item recorded (TrashPagePayload.props). Best effort: a sidecar never fails a restore. */

function humanizeSlug(slug: string): string {
  return slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}


function validVisibility(v: unknown): 'private' | 'instance' | 'public' {
  return v === 'instance' || v === 'public' ? v : 'private';
}

/**
 * Puts the public-site publish settings (migrations 038 and 040) of a restored space
 * back. A subdomain / custom domain is unique across the instance and may have
 * been claimed by another space while this one sat in the trash: then the
 * claim is simply left empty (the admin picks a new one) instead of failing
 * the whole restore.
 */
async function restorePublicSettings(slug: string, settings: TrashSpaceSnapshot['publicSettings'] | undefined): Promise<void> {
  if (!settings) return;
  const primaryHost = settings.primaryHost === 'path' || settings.primaryHost === 'subdomain' || settings.primaryHost === 'domain' ? settings.primaryHost : 'auto';
  await query('UPDATE spaces SET public_allow_download = $2, public_allow_assistant = $3, public_indexing = $4, public_primary_host = $5 WHERE slug = $1', [
    slug,
    settings.allowDownload === true,
    settings.allowAssistant === true,
    settings.indexing !== false,
    primaryHost,
  ]);

  // One at a time: losing one claim must not cost the other.
  if (settings.subdomain) await withSavepoint(() => query('UPDATE spaces SET public_subdomain = $2 WHERE slug = $1', [slug, settings.subdomain])).catch(() => undefined);

  if (settings.domain) await withSavepoint(() => query('UPDATE spaces SET public_domain = $2 WHERE slug = $1', [slug, settings.domain])).catch(() => undefined);
}

function validAssetMode(v: unknown): 'store' | 'repo' {
  return v === 'repo' ? 'repo' : 'store';
}

async function restoreSpaceItem(actor: User, row: TrashRow): Promise<TrashRestoreResponse> {
  return authorization.transaction(async () => {
    const snapshot = row.payload;

    if (!snapshot?.name) throw conflict('trash space metadata is unavailable');
    const policies = sourcePolicy(row), before = new Set((await authorization.current()).nodes.map(n=>n.id));
    const principal = await actorFor(actor);
    const original = row.page_id || row.space_slug;
    let slug = original, n = 1;

    while (await authorization.node(slug) || await storage.spaceExists(slug)) slug = `${original}-restored${n===1?'':`-${n}`}`, n++;
    await query(`INSERT INTO spaces(slug,name,status,visibility,asset_mode,created_by) VALUES($1,$2,'local','private',$3,$4)`,[slug,snapshot.name,validAssetMode(snapshot.assetMode),actor.id]);
    await registerSpace(principal,slug,snapshot.name);
    await restorePublicSettings(slug,snapshot.publicSettings);

    for (const setting of snapshot.settings ?? []) await query('INSERT INTO space_settings(space_slug,name,content) VALUES($1,$2,$3)',[slug,setting.name,setting.content]);
    await restoreRows(actor,row,slug,rel=>rel);
    await applyRestoredPolicy(principal,slug,policies,before,rel=>rel);
    await query('DELETE FROM trash_items WHERE id=$1',[row.id]);

    return {restoredPath:'',pageId:slug,space:slug,renamed:slug!==original};
  });
}

export async function restoreTrashItem(actor: User, id: string): Promise<TrashRestoreResponse> {
  const row = await requireVisibleRow(actor, id);

  if (!await canReadTrashedTarget(actor, row)) throw notFound('trash item');

  if (row.kind === 'space') return restoreSpaceItem(actor, row);

  return restorePageItem(actor, row);
}

// ---------------------------------------------------------------------------
// DELETE /api/trash/:id (permanently) + DELETE /api/trash ("empty the trash")
// ---------------------------------------------------------------------------

export async function purgeTrashItem(actor: User, id: string): Promise<{ ok: true }> {
  const row = await requireVisibleRow(actor, id);
  await purgeRows(row);

  return { ok: true };
}

/** Permanently removes every item the caller can see (optionally narrowed to one space). Files first, row second — a crash in between leaves a row whose missing files requireTrashContent later self-heals. */
export async function emptyTrash(actor: User, space?: string): Promise<{ removed: number }> {
  const scope = await trashScopeFor(actor);
  const rows = await query<TrashRow>('SELECT * FROM trash_items ORDER BY deleted_at');
  const targets: TrashRow[] = [];

  for (const row of rows) if (rowVisible(row, actor, scope) && (!space || row.space_slug === space) && await canReadTrashedTarget(actor, row)) targets.push(row);

  for (const row of targets) {
    await purgeRows(row);
  }

  return { removed: targets.length };
}
