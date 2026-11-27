/**
 * Link resolution of one page for its index writer (ADR 0025 R1 step 2.4, R3):
 * the pages and files its own links could mean, read on the writer's client,
 * then classified in memory with resolve.ts (the md rules and the wikilink
 * rules, nearest-folder included). A non-page target is 'asset' only when its
 * file exists, else 'unresolved'.
 *
 * Each link row records the space it resolved against and that space's
 * generation (`space_index_gen`), read before the targets. A wikilink, a
 * Markdown link or an asset link resolves against its own space; an app link
 * by folder route (`/s/<space>`, `/s/<space>/d/<folder>`) against the space it
 * names. An external link and an app link by page id (`/s/<space>/p/<id>`, in
 * ANY space) record no space: a page id never returns, and the foreign key
 * sets a deleted target to NULL. A structural write bumps the generation of
 * every space it changes, so a row resolved against an older generation is
 * stale and its page is indexed again (R3, R4).
 */
import type { LinkKind } from '../../shared/contracts.js';
import { getPool, type Db } from '../db/pool.js';
import { timeSlicer } from '../markdownAst.js';
import { instanceHost } from '../publicUrl.js';
import { buildPagePathIndex, wikilinkBasenames } from '../wikilinks.js';
import type { ParsedLink } from './parse.js';
import { posixParent } from './pageMeta.js';
import {
  APP_LINK_SHAPE,
  appDirCandidates,
  appFilesPath,
  classifyLinkTarget,
  fileLinkCandidates,
  isExternalHref,
  isWikiSyntax,
  markdownLinkCandidates,
  parseAppLink,
  resolveRelative,
  type AppLinkRef,
  type AppPageLookup,
  type FileLookup,
  type PageLookup,
} from './resolve.js';

/** Every folder `paths` live in (`a/b/c.png` -> `a`, `a/b`). */
function foldersOf(paths: Iterable<string>): Set<string> {
  const out = new Set<string>();

  for (const p of paths) {
    let i = p.indexOf('/');

    while (i !== -1) {
      out.add(p.slice(0, i));
      i = p.indexOf('/', i + 1);
    }
  }

  return out;
}

/** What the links in scope could mean, for the scoped load: exact paths, wikilink basenames, folder candidates. */
interface Wanted {
  exact: string[];
  basenames: string[];
  folders: string[];
}

async function loadPages(db: Db, space: string, wanted: Wanted | null): Promise<PageLookup> {
  const rows =
    wanted === null
      ? await rowsOf<{ id: string; path: string }>(db, 'SELECT id, path FROM pages_index WHERE space_slug = $1', [space])
      : wanted.exact.length === 0 && wanted.basenames.length === 0
        ? []
        : await rowsOf<{ id: string; path: string }>(db,
            `SELECT id, path FROM pages_index
              WHERE space_slug = $1 AND (path = ANY($2::text[]) OR lower(regexp_replace(path, '^.*/', '')) = ANY($3::text[]))`,
            [space, wanted.exact, wanted.basenames],
          );

  const idByPath = new Map(rows.map((r) => [r.path, r.id]));
  const files = await loadFiles(db, space, wanted, wanted === null ? rows.map((r) => r.path) : []);

  return { idAt: (p) => idByPath.get(p) ?? null, wikiIndex: buildPagePathIndex(rows.map((r) => r.path)), files, space };
}

/** The space's files (`space_files`) the links in scope could mean; `allPagePaths` (scope 'all') also makes their folders known. */
async function loadFiles(db: Db, space: string, wanted: Wanted | null, allPagePaths: string[]): Promise<FileLookup> {
  let paths: string[];
  let folders: Set<string>;

  if (wanted === null) {
    paths = (await rowsOf<{ path: string }>(db, 'SELECT path FROM space_files WHERE space_slug = $1', [space])).map((r) => r.path);
    folders = foldersOf([...allPagePaths, ...paths]);
  } else {
    paths =
      wanted.exact.length === 0 && wanted.basenames.length === 0
        ? []
        : (
            await rowsOf<{ path: string }>(db,
              `SELECT path FROM space_files
                WHERE space_slug = $1 AND (path = ANY($2::text[]) OR lower(regexp_replace(path, '^.*/', '')) = ANY($3::text[]))`,
              [space, wanted.exact, wanted.basenames],
            )
          ).map((r) => r.path);
    folders =
      wanted.folders.length === 0
        ? new Set()
        : new Set(
            (
              await rowsOf<{ d: string }>(db,
                `SELECT d FROM unnest($2::text[]) AS d
                  WHERE EXISTS (SELECT 1 FROM space_files f WHERE f.space_slug = $1 AND left(f.path, length(d) + 1) = d || '/')
                     OR EXISTS (SELECT 1 FROM pages_index p WHERE p.space_slug = $1 AND left(p.path, length(d) + 1) = d || '/')`,
                [space, wanted.folders],
              )
            ).map((r) => r.d),
          );
  }

  const exact = new Set(paths);

  return { has: (p) => exact.has(p), wikiIndex: buildPagePathIndex(paths), isFolder: (p) => folders.has(p) };
}

/** The pages `refs` may name — by id in any space, and the index pages of the folder routes — in two queries at most. */
async function loadAppPages(db: Db, refs: AppLinkRef[]): Promise<AppPageLookup> {
  const ids = [...new Set(refs.flatMap((r) => (r.kind === 'page' ? [r.id] : [])))];
  const dirRefs = refs.filter((r): r is Extract<AppLinkRef, { kind: 'dir' }> => r.kind === 'dir');
  const byId = new Map<string, { space: string; path: string }>();

  if (ids.length > 0) {
    const rows = await rowsOf<{ id: string; space_slug: string; path: string }>(db,
      `SELECT id, space_slug, path FROM pages_index WHERE id = ANY($1::text[]) AND kind <> 'folder'`,
      [ids],
    );

    for (const r of rows) byId.set(r.id, { space: r.space_slug, path: r.path });
  }

  const atPath = new Map<string, { id: string; path: string }>();

  if (dirRefs.length > 0) {
    const spaces = [...new Set(dirRefs.map((r) => r.space))];
    const paths = [...new Set(dirRefs.flatMap((r) => appDirCandidates(r.dir)))];

    const rows = await rowsOf<{ id: string; space_slug: string; path: string }>(db,
      `SELECT id, space_slug, path FROM pages_index WHERE space_slug = ANY($1::text[]) AND path = ANY($2::text[]) AND kind <> 'folder'`,
      [spaces, paths],
    );

    for (const r of rows) atPath.set(`${r.space_slug}\u0000${r.path}`, { id: r.id, path: r.path });
  }

  return {
    byId: (id) => byId.get(id) ?? null,
    dirPage: (space, dir) => {
      for (const candidate of appDirCandidates(dir)) {
        const hit = atPath.get(`${space}\u0000${candidate}`);

        if (hit) return hit;
      }

      return null;
    },
  };
}

/** Every file of the space (`space_files`) as the link resolver sees it - for readers outside the index (the exports resolve an attachment by name the way the index did). */
export function loadSpaceFiles(space: string): Promise<FileLookup> {
  return loadFiles(getPool(), space, null, []);
}

async function rowsOf<T extends object>(db: Db, text: string, params: unknown[]): Promise<T[]> {
  return (await db.query<T & Record<string, unknown>>(text, params)).rows;
}

/** A link of the page, classified, with the space it resolved against (null for none) and that space's generation. */
export interface ResolvedLink extends ParsedLink {
  kind: LinkKind;
  targetPath: string;
  targetPageId: string | null;
  resolvedSpace: string | null;
  resolvedGen: number;
}

/** The space each link resolves against (R3): null for an external link and an app link by page id. */
function linkSpace(link: ParsedLink, space: string, appHost: string): string | null {
  if (!isWikiSyntax(link.syntax)) {
    const app = parseAppLink(link.linkPath, appHost);

    if (app) return app.kind === 'dir' ? app.space : null;
  }

  const appPath = link.linkPath.startsWith('/') ? appFilesPath(link.linkPath, space) : null;

  if (appPath === null && isExternalHref(link.linkPath)) return null;

  return space;
}

/** The generation of every space in `spaces` (0 for a space with no row: an absent space). */
export async function readGenerations(db: Db, spaces: readonly string[]): Promise<Map<string, number>> {
  const rows = await rowsOf<{ space_slug: string; gen: string }>(db, 'SELECT space_slug, gen FROM space_index_gen WHERE space_slug = ANY($1::text[])', [[...new Set(spaces)]]);
  const out = new Map<string, number>(spaces.map((s) => [s, 0]));

  for (const r of rows) out.set(r.space_slug, Number(r.gen));

  return out;
}

/** The spaces the links of a page in `space` resolve against: read their generations before the targets. */
export function linkSpaces(links: readonly ParsedLink[], space: string): string[] {
  const host = instanceHost();
  const out = new Set<string>([space]);

  for (const l of links) {
    const s = linkSpace(l, space, host);

    if (s) out.add(s);
  }

  return [...out];
}

/**
 * Classifies the own links of the page at `relPath` in `space` against the pages and files there are now, read on
 * `db`. `gens` holds the generations read before (readGenerations).
 */
export async function resolveOwnLinks(db: Db, space: string, relPath: string, links: readonly ParsedLink[], gens: ReadonlyMap<string, number>): Promise<ResolvedLink[]> {
  if (links.length === 0) return [];
  const sourceDir = posixParent(relPath);
  const exact = new Set<string>();
  const basenames = new Set<string>();
  const folders = new Set<string>();
  const tick = timeSlicer();

  for (const link of links) {
    await tick();

    if (isWikiSyntax(link.syntax)) {
      for (const b of wikilinkBasenames(link.linkPath)) basenames.add(b);
      continue;
    }

    // A Sotai app URL names its page by id or route, not by a path of this space (loadAppPages below).
    if (APP_LINK_SHAPE.test(link.linkPath)) continue;
    const appPath = link.linkPath.startsWith('/') ? appFilesPath(link.linkPath, space) : null;

    // A markdown link may name an attachment by its name too (resolve.ts): the files named like it.
    if (appPath === null) for (const b of wikilinkBasenames(link.linkPath)) basenames.add(b);
    const resolved = appPath ?? resolveRelative(sourceDir, link.linkPath);

    if (resolved === null) continue;

    for (const c of markdownLinkCandidates(resolved)) exact.add(c);

    for (const c of fileLinkCandidates(resolved)) {
      exact.add(c);
      folders.add(c);
    }
  }

  const appHost = instanceHost();

  const appRefs = links.flatMap((l) => {
    if (isWikiSyntax(l.syntax)) return [];
    const ref = parseAppLink(l.linkPath, appHost);

    return ref ? [ref] : [];
  });

  const pages: PageLookup = {
    ...(await loadPages(db, space, { exact: [...exact], basenames: [...basenames], folders: [...folders] })),
    appHost,
    app: await loadAppPages(db, appRefs),
  };

  // A page can hold tens of thousands of links: classified in slices, never holding the event loop long.
  const out: ResolvedLink[] = [];

  for (const link of links) {
    await tick();
    const target = classifyLinkTarget(link.syntax, link.linkPath, sourceDir, pages);
    const resolvedSpace = linkSpace(link, space, appHost);
    out.push({ ...link, ...target, resolvedSpace, resolvedGen: resolvedSpace === null ? 0 : (gens.get(resolvedSpace) ?? 0) });
  }

  return out;
}
