/**
 * Reads of the page index (index v2, Obsidian brief wave 1b) for REST and MCP.
 * Every query filters with accessSql.ts's visiblePagesSql IN SQL — the same
 * rules as search — so a page the caller may not read is never returned, never
 * counted, and never named through a link:
 *  - backlinks, tags, unresolved links and orphans count only SOURCE pages the
 *    caller may read; `_templates/` sources are left out (a template is not
 *    content);
 *  - an outbound link whose target page the caller may not read is reported the
 *    way a missing page is (kind 'unresolved', no id, no fragment check, the
 *    path as written) — the MCP "page not found" rule: a closed page and a page
 *    that does not exist look the same.
 * A link's fragment check is read from the target's headings and blocks when
 * the link is read, never stored (ADR 0025 R2). One metadata response reads in
 * one REPEATABLE READ snapshot (R7).
 */
import type {
  BacklinkContext,
  LinkFragmentKind,
  LinkKind,
  LinkSyntax,
  OrphanPage,
  PageHeading,
  PageLinkRef,
  PageMeta,
  PageMetadata,
  PageTagRef,
  SpaceTag,
  UnresolvedLinksResponse,
} from '../../shared/contracts.js';
import { getPool, query, queryOne, type Db } from '../db/pool.js';
import { notFound } from '../errors.js';
import { instanceHost } from '../publicUrl.js';
import { sqlParam, visiblePagesSql, type PageViewer } from '../authorization/visibility.js';
import { APP_LINK_SHAPE, appLinkRoute, isWikiSyntax, parseAppLink, unresolvedWikiPath } from './resolve.js';

/** A public site does not publish front matter (search.ts says the same): no properties, and only the tags written in the body. */
export const bodyTagsOnly = (viewer: PageViewer, alias: string): string => (viewer.kind === 'public' ? ` AND ${alias}.source = 'body'` : '');

/**
 * A link to a page the viewer cannot read counts as unresolved, with the target path an absent target would have:
 * the SQL form of what getPageLinks does per link. Over `page_links l` LEFT JOIN `pages_index t` on its target;
 * `targetVisible` is visiblePagesSql over `t`. Aggregates (unresolved listings, graph ghosts) use it, so a hidden
 * page and a missing one look the same. `targetPath` adds its own parameter to the query that selects it.
 */
export function viewerUnresolvedSql(targetVisible: string): { unresolved: string; targetPath: (params: unknown[]) => string } {
  const hidden = `(l.kind = 'page' AND NOT (t.id IS NOT NULL AND ${targetVisible}))`;

  return {
    unresolved: `(l.kind = 'unresolved' OR ${hidden})`,
    targetPath: (params) => `CASE WHEN NOT ${hidden} THEN l.target_path
      WHEN l.syntax IN ('wikilink', 'embed') THEN CASE WHEN l.link_path ~* '\\.md$' THEN l.link_path ELSE l.link_path || '.md' END
      WHEN l.link_path ~* ${sqlParam(params, APP_LINK_SHAPE.source)}::text THEN l.link_path ELSE l.target_path END`,
  };
}

const ORDER_SENTINEL = Number.MAX_SAFE_INTEGER;

export const UNRESOLVED_DEFAULT_LIMIT = 100;

export const UNRESOLVED_MAX_LIMIT = 500;

/** `?limit=` / the MCP argument -> 1..500, default 100. */
export function clampUnresolvedLimit(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;

  if (!Number.isFinite(n)) return UNRESOLVED_DEFAULT_LIMIT;

  return Math.min(UNRESOLVED_MAX_LIMIT, Math.max(1, Math.floor(n)));
}

/** `?offset=` -> a non-negative integer, default 0. */
export function clampOffset(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;

  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export type VisibleBacklink = PageMeta & BacklinkContext;

interface BacklinkRow {
  id: string;
  space_slug: string;
  path: string;
  kind: PageMeta['kind'];
  title: string;
  sort_order: number | null;
  status: string | null;
  updated_at: string;
  syntax: LinkSyntax;
  fragment: string | null;
  line: number;
  context: string;
}

/**
 * GET /api/pages/:id/backlinks and MCP sotai_get_backlinks: one entry per resolved
 * page link INTO `targetPageId` from a source the viewer may read — the page's
 * usual meta plus where the link is (syntax, fragment, line, context). A page
 * linking twice appears twice (clients dedupe by id); sorted by title, path, line.
 */
export async function getVisibleBacklinks(targetPageId: string, viewer: PageViewer): Promise<VisibleBacklink[]> {
  const params: unknown[] = [targetPageId];
  const visible = await visiblePagesSql('p', viewer, params, { excludeTemplates: true });

  const rows = await query<BacklinkRow>(
    `SELECT p.id, p.space_slug, p.path, p.kind, p.title, p.sort_order, p.status, p.updated_at,
            l.syntax, l.fragment, l.line, l.context
       FROM page_links l
       JOIN pages_index p ON p.id = l.source_page_id
      WHERE l.target_page_id = $1 AND l.kind = 'page' AND ${visible}
      ORDER BY p.title, p.path, l.line, l.id`,
    params,
  );

  return rows.map((r) => ({
    id: r.id,
    space: r.space_slug,
    path: r.path,
    kind: r.kind,
    title: r.title,
    order: r.sort_order ?? ORDER_SENTINEL,
    status: (r.status ?? 'published') as PageMeta['status'],
    updatedAt: new Date(r.updated_at).toISOString(),
    syntax: r.syntax,
    fragment: r.fragment,
    line: r.line,
    context: r.context,
  }));
}

interface LinkRow {
  target_path: string;
  link_path: string;
  target_page_id: string | null;
  syntax: LinkSyntax;
  kind: LinkKind;
  fragment: string | null;
  fragment_kind: LinkFragmentKind | null;
  fragment_resolved: boolean | null;
  display_text: string | null;
  line: number;
  context: string;
  target_visible: boolean;
  source_space: string;
  target_space: string | null;
  target_rel: string | null;
}

/** Whether the target page has the heading slug or block id of the link: read now, from the target's own rows (R2). */
export const FRAGMENT_RESOLVED_SQL = `CASE
    WHEN l.fragment_key IS NULL OR l.target_page_id IS NULL OR l.kind <> 'page' THEN NULL
    WHEN l.fragment_kind = 'block' THEN EXISTS (SELECT 1 FROM page_blocks b WHERE b.page_id = l.target_page_id AND lower(b.block_id) = l.fragment_key)
    ELSE EXISTS (SELECT 1 FROM page_headings h WHERE h.page_id = l.target_page_id AND h.slug = l.fragment_key)
  END`;

/** The outbound links statement of a page for `viewer`. The visibility rules are built first: they may read, and must not inside a snapshot. */
async function pageLinksStatement(pageId: string, viewer: PageViewer): Promise<{ text: string; params: unknown[] }> {
  const params: unknown[] = [pageId];
  // A link target is "seen" by the same rules as any page, templates included (a link to one is a real link).
  const targetVisible = await visiblePagesSql('t', viewer, params);

  return {
    text: `SELECT l.target_path, l.link_path, l.target_page_id, l.syntax, l.kind, l.fragment, l.fragment_kind,
            ${FRAGMENT_RESOLVED_SQL} AS fragment_resolved,
            l.display_text, l.line, l.context,
            (t.id IS NOT NULL AND ${targetVisible}) AS target_visible,
            s.space_slug AS source_space, t.space_slug AS target_space, t.path AS target_rel
       FROM page_links l
       JOIN pages_index s ON s.id = l.source_page_id
       LEFT JOIN pages_index t ON t.id = l.target_page_id
      WHERE l.source_page_id = $1
      ORDER BY l.line, l.id`,
    params,
  };
}

function toLinkRef(l: LinkRow, appHost: string): PageLinkRef {
  const hidden = l.kind === 'page' && !l.target_visible;
  // An app link by page id names its target by id, in any space: its path is the target row's now (its route
  // when it lives in another space), so a move of the target shows at once.
  const byId = !hidden && l.kind === 'page' && l.target_space !== null && l.target_rel !== null && !isWikiSyntax(l.syntax) && parseAppLink(l.link_path, appHost)?.kind === 'page';

  const resolvedPath = byId
    ? (l.target_space === l.source_space ? l.target_rel! : appLinkRoute({ space: l.target_space!, kind: 'page', id: l.target_page_id! }))
    : l.target_path;

  return {
    // The path as written is not a leak, even for a target the caller cannot read; the reading view matches wikilinks by it.
    linkPath: l.link_path,
    // A hidden app link (`/s/<space>/p/<id>`) was resolved BY ID: its target_path is the closed page's path, which
    // the link as written does not say — report the route as written instead.
    targetPath: hidden ? (isWikiSyntax(l.syntax) ? unresolvedWikiPath(l.link_path) : APP_LINK_SHAPE.test(l.link_path) ? l.link_path : l.target_path) : resolvedPath,
    targetPageId: hidden ? null : l.target_page_id,
    syntax: l.syntax,
    kind: hidden ? 'unresolved' : l.kind,
    fragment: l.fragment,
    fragmentKind: l.fragment_kind,
    fragmentResolved: hidden ? null : l.fragment_resolved,
    displayText: l.display_text,
    line: l.line,
    context: l.context,
  };
}

async function readLinks(db: Db, statement: { text: string; params: unknown[] }): Promise<PageLinkRef[]> {
  const rows = (await db.query<LinkRow & Record<string, unknown>>(statement.text, statement.params)).rows;
  const appHost = instanceHost();

  return rows.map((l) => toLinkRef(l, appHost));
}

/**
 * The typed outbound links of a page, for what `viewer` may read (the route checks the page itself). A target the
 * viewer cannot read is reported like a missing one — kind 'unresolved', no id, no fragment check, the path as
 * written. Used by GET /api/pages/:id/meta (inside PageMetadata) and by the public site's /links route, which
 * sends ONLY this.
 */
export async function getPageLinks(pageId: string, viewer: PageViewer): Promise<PageLinkRef[]> {
  return readLinks(getPool(), await pageLinksStatement(pageId, viewer));
}

/**
 * GET /api/pages/:id/meta and MCP sotai_get_page_metadata, for a page the caller may already read (the route checks).
 * Everything comes from one fresh, short read-only REPEATABLE READ snapshot, the page row included, so the response
 * is one revision of the index (R7). A page gone by then answers 404.
 */
export async function getPageMetadata(page: { id: string }, viewer: PageViewer): Promise<PageMetadata> {
  const links = await pageLinksStatement(page.id, viewer);
  const countParams: unknown[] = [page.id];
  const sourceVisible = await visiblePagesSql('s', viewer, countParams, { excludeTemplates: true });
  const client = await getPool().connect();
  let read;

  try {
    await client.query('BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ');

    const row = (await client.query<{ id: string; space_slug: string; path: string; title: string; frontmatter: Record<string, unknown> | null; meta_version: number }>(
      'SELECT id, space_slug, path, title, frontmatter, meta_version FROM pages_index WHERE id = $1', [page.id])).rows[0];

    if (!row) throw notFound('page');
    read = {
      row,
      headings: (await client.query<PageHeading>('SELECT level, text, slug, line FROM page_headings WHERE page_id = $1 ORDER BY position', [page.id])).rows,
      blocks: (await client.query<{ blockId: string; line: number }>('SELECT block_id AS "blockId", line FROM page_blocks WHERE page_id = $1 ORDER BY line, block_id', [page.id])).rows,
      tags: (await client.query<PageTagRef>(`SELECT tag, source, line FROM page_tags t WHERE page_id = $1${bodyTagsOnly(viewer, 't')} ORDER BY (source = 'body'), line NULLS FIRST, tag`, [page.id])).rows,
      links: await readLinks(client, links),
      count: (await client.query<{ n: number }>(
        `SELECT COUNT(*)::int AS n
           FROM page_links l JOIN pages_index s ON s.id = l.source_page_id
          WHERE l.target_page_id = $1 AND l.kind = 'page' AND ${sourceVisible}`,
        countParams,
      )).rows[0],
    };
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  const { row } = read;

  return {
    id: row.id,
    space: row.space_slug,
    path: row.path,
    title: row.title,
    headings: read.headings,
    blocks: read.blocks,
    tags: read.tags,
    properties: viewer.kind === 'public' ? {} : (row.frontmatter ?? {}),
    links: read.links,
    backlinkCount: read.count?.n ?? 0,
    metaVersion: row.meta_version ?? 0,
  };
}

/** GET /api/spaces/:space/tags: every tag on a page the caller may read, with the number of such pages; by tag. */
export async function listSpaceTags(space: string, viewer: PageViewer): Promise<SpaceTag[]> {
  const params: unknown[] = [space];
  const visible = await visiblePagesSql('p', viewer, params, { excludeTemplates: true });

  return query<SpaceTag>(
    `SELECT t.tag, COUNT(DISTINCT t.page_id)::int AS pages
       FROM page_tags t
       JOIN pages_index p ON p.id = t.page_id
      WHERE p.space_slug = $1 AND ${visible}${bodyTagsOnly(viewer, 't')}
      GROUP BY t.tag
      ORDER BY t.tag`,
    params,
  );
}

/** A tag with the pages that carry it exactly and the pages under it (itself or any child), as the viewer may read them. */
export interface SpaceTagCount {
  tag: string;
  /** Distinct readable pages carrying this very tag — the `pages` of GET /api/spaces/:space/tags. */
  pages: number;
  /** Distinct readable pages carrying this tag or a child `tag/…`. */
  total: number;
}

/**
 * Every tag the viewer can see in a space, and every ancestor of one (`a/b` makes `a` a row too), with both counts:
 * the same visibility rule and the same `pages` as listSpaceTags (MCP sotai_list_tags builds the tree from it).
 */
export async function listSpaceTagCounts(space: string, viewer: PageViewer): Promise<SpaceTagCount[]> {
  const params: unknown[] = [space];
  const visible = await visiblePagesSql('p', viewer, params, { excludeTemplates: true });

  return query<SpaceTagCount>(
    `SELECT a.node AS tag,
            COUNT(DISTINCT t.page_id) FILTER (WHERE t.tag = a.node)::int AS pages,
            COUNT(DISTINCT t.page_id)::int AS total
       FROM page_tags t
       JOIN pages_index p ON p.id = t.page_id
       CROSS JOIN LATERAL (
         SELECT array_to_string((string_to_array(t.tag, '/'))[1:n], '/') AS node
           FROM generate_series(1, cardinality(string_to_array(t.tag, '/'))) AS n
       ) a
      WHERE p.space_slug = $1 AND ${visible}${bodyTagsOnly(viewer, 't')}
      GROUP BY a.node
      ORDER BY a.node`,
    params,
  );
}

/** GET /api/spaces/:space/unresolved-links: links to nothing, from sources the caller may read; by target path, then source path. */
export async function listUnresolvedLinks(space: string, viewer: PageViewer, page: { limit: number; offset: number }): Promise<UnresolvedLinksResponse> {
  const params: unknown[] = [space];
  const visible = await visiblePagesSql('p', viewer, params, { excludeTemplates: true });
  const target = viewerUnresolvedSql(await visiblePagesSql('t', viewer, params));

  const from = `FROM page_links l JOIN pages_index p ON p.id = l.source_page_id LEFT JOIN pages_index t ON t.id = l.target_page_id
    WHERE p.space_slug = $1 AND ${target.unresolved} AND ${visible}`;

  const total = await queryOne<{ n: number }>(`SELECT COUNT(*)::int AS n ${from}`, params);
  const listParams = [...params];
  const limit = sqlParam(listParams, page.limit);
  const offset = sqlParam(listParams, page.offset);

  const rows = await query<{
    source_id: string;
    source_path: string;
    source_title: string;
    target_path: string;
    syntax: LinkSyntax;
    fragment: string | null;
    line: number;
    context: string;
  }>(
    `SELECT p.id AS source_id, p.path AS source_path, p.title AS source_title, ${target.targetPath(listParams)} AS target_path, l.syntax, l.fragment, l.line, l.context
       ${from}
      ORDER BY 4, p.path, l.line, l.id
      LIMIT ${limit} OFFSET ${offset}`,
    listParams,
  );

  return {
    links: rows.map((r) => ({
      sourceId: r.source_id,
      sourcePath: r.source_path,
      sourceTitle: r.source_title,
      targetPath: r.target_path,
      syntax: r.syntax,
      fragment: r.fragment,
      line: r.line,
      context: r.context,
    })),
    total: total?.n ?? 0,
  };
}

/**
 * GET /api/spaces/:space/orphans: pages the caller may read that no page they
 * may read links to (a page's links to itself do not count) — except the space
 * index page, `_templates/` and `.agent/`. By path.
 */
export async function listOrphans(space: string, viewer: PageViewer): Promise<OrphanPage[]> {
  const params: unknown[] = [space];
  const visible = await visiblePagesSql('p', viewer, params, { excludeTemplates: true });
  const sourceVisible = await visiblePagesSql('s', viewer, params, { excludeTemplates: true });

  const rows = await query<{ id: string; path: string; title: string; updated_at: string }>(
    `SELECT p.id, p.path, p.title, p.updated_at
       FROM pages_index p
      WHERE p.space_slug = $1 AND ${visible}
        AND NOT (p.path = '.agent' OR substr(p.path, 1, 7) = '.agent/')
        AND NOT (p.is_index AND strpos(p.path, '/') = 0)
        AND NOT EXISTS (
          SELECT 1 FROM page_links l JOIN pages_index s ON s.id = l.source_page_id
           WHERE l.target_page_id = p.id AND l.kind = 'page' AND s.id <> p.id AND ${sourceVisible}
        )
      ORDER BY p.path`,
    params,
  );

  return rows.map((r) => ({ id: r.id, path: r.path, title: r.title, updatedAt: new Date(r.updated_at).toISOString() }));
}
