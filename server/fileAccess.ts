import { requestFrom as auditRequest } from './authorization/identity.js';
import * as authorization from './authorization/store.js';
import { snapshot } from './authz/replay.js';
import { grantedRole } from './authz/views.js';
import { admin } from './authz/subjects.js';
import { sendBytes } from './content/sendBytes.js';
import { normalizeFilePath } from './content/filePath.js';

import path from 'node:path';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import * as session from './auth/session.js';
import { optionalIdentity } from './auth/identity.js';
import * as collab from './collab.js';
import { query } from './db/pool.js';
import { forbidden, notFound } from './errors.js';
import { resolveShareScope, type ShareScope } from './export/shareScope.js';
import * as pageAccess from './pageAccess.js';
import { getPublicSpace, publicReadablePageIds } from './publicSites.js';
import { serveHeaders } from './safeServe.js';
import { readStoredFile } from './content/storedFiles.js';
import * as storage from './storage.js';
import type { PageIndexEntry } from './storage.js';
import { queryString } from './validate.js';

type PageKind = PageIndexEntry['kind'];

/** What reading a page's references needs — a full PageIndexEntry fits, and so does a light row. */
type PageSource = Pick<PageIndexEntry, 'id' | 'space' | 'relPath' | 'kind'>;


const REFERENCING_KINDS: ReadonlySet<PageKind> = new Set(['doc', 'table', 'form']);

/** Page kinds that are a file to look at, not a source to read — embeddable/linkable by another page. */
const FILE_LIKE_KINDS: ReadonlySet<PageKind> = new Set(['board', 'pdf', 'office']);

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

/**
 * The space-relative path a request names, or undefined when it must never
 * be served (see the module doc). Empty segments collapse; nothing else is
 * rewritten.
 */


function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** `href` as written in the page at `pagePath`, resolved to a space-relative file path — undefined for anything that is not a file of this space. */
function resolveReference(rawHref: string, pagePath: string, space: string): string | undefined {
  let href = rawHref.trim();

  if (href.startsWith('<') && href.endsWith('>')) href = href.slice(1, -1).trim();
  href = href.split('#')[0].split('?')[0];

  if (!href || href.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(href)) return undefined;

  let segments: string[];

  if (href.startsWith('/')) {
    const prefix = `/files/${space}/`;

    if (!href.startsWith(prefix) && !safeDecode(href).startsWith(prefix)) return undefined;
    segments = safeDecode(href.slice(href.indexOf('/', '/files/'.length) + 1)).split('/');
  } else {
    const dir = pagePath.includes('/') ? pagePath.slice(0, pagePath.lastIndexOf('/')).split('/') : [];
    segments = [...dir, ...safeDecode(href).split('/')];
  }

  const out: string[] = [];

  for (const segment of segments) {
    if (segment === '' || segment === '.') continue;

    if (segment === '..') {
      if (out.length === 0) return undefined; // escapes the space root
      out.pop();
    } else {
      out.push(segment);
    }
  }

  return normalizeFilePath(out.join('/'));
}

const INLINE_TARGET_RE = /\]\(\s*(<[^>]*>|[^()\s]*(?:\([^()]*\)[^()\s]*)*)/g;

const REF_DEF_RE = /^\s{0,3}\[[^\]]+\]:\s*(<[^>]*>|\S+)/gm;

const HTML_ATTR_RE = /\b(?:src|href|poster|data)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

const FILES_URL_RE = /\/files\/[^\s"'()<>[\]]+/g;


export function referencedFiles(text: string, pagePath: string, space: string): Set<string> {
  const out = new Set<string>();

  const add = (href: string | undefined) => {
    if (!href) return;
    const resolved = resolveReference(href, pagePath, space);

    if (resolved) out.add(resolved);
  };

  for (const m of text.matchAll(INLINE_TARGET_RE)) add(m[1]);

  for (const m of text.matchAll(REF_DEF_RE)) add(m[1]);

  for (const m of text.matchAll(HTML_ATTR_RE)) add(m[1] ?? m[2]);

  for (const m of text.matchAll(FILES_URL_RE)) add(m[0]);

  return out;
}


/** The files a page references right now: its file on disk, plus the live collab text of a doc being edited (not flushed yet). */
async function pageReferences(page: PageSource): Promise<Set<string>> {
  if (!REFERENCING_KINDS.has(page.kind)) return new Set();
  let refs = new Set<string>();
  const text = await storage.readCommittedBody(page.id).catch(() => undefined);

  if (text !== undefined) {
    refs = referencedFiles(text, page.relPath, page.space);
  }

  const live = page.kind === 'doc' && collab.isDocLive(page.id) ? collab.getLiveText(page.id) : undefined;

  return live ? new Set([...refs, ...referencedFiles(live, page.relPath, page.space)]) : refs;
}

async function anyReferences(pages: Iterable<PageSource>, relPath: string): Promise<boolean> {
  for (const page of pages) if ((await pageReferences(page)).has(relPath)) return true;

  return false;
}

/**
 * The indexed page(s) stored at `relPath`. Case-insensitive on purpose: on a
 * case-insensitive filesystem `SECRET.md` opens `secret.md`, and must meet
 * that page's check rather than slip through as "not a page". An exact match
 * wins when there is one (a case-sensitive filesystem holding both).
 */
async function pagesAt(space: string, relPath: string): Promise<Array<{ id: string; path: string; kind: PageKind }>> {
  const rows = await query<{ id: string; path: string; kind: PageKind }>(
    'SELECT id, path, kind FROM pages_index WHERE space_slug = $1 AND lower(path) = lower($2)',
    [space, relPath],
  );

  const exact = rows.filter((row) => row.path === relPath);

  return exact.length > 0 ? exact : rows;
}

// ---------------------------------------------------------------------------
// Authorization
// ---------------------------------------------------------------------------

/**
 * The rule behind both token-less callers: may `relPath` of `space` be read by
 * somebody whose whole grant is the page set `allowedIds`? Three ways in (module
 * doc): the file IS a page of the set; it is a file-like page (board/PDF/Office)
 * open to the whole space and referenced by a page of the set; or it is a
 * non-page file referenced by a page of the set. `sourceBatches` lists the
 * pages of the set whose content can reference files, lazily and in order
 * (cheap batch first), so a hit in the first never loads the rest.
 */
async function mayReadFromPageSet(
  space: string,
  relPath: string,
  allowedIds: ReadonlySet<string>,
  sourceBatches: ReadonlyArray<() => Promise<Iterable<PageSource>> | Iterable<PageSource>>,
): Promise<boolean> {
  const pages = await pagesAt(space, relPath);

  if (pages.length > 0 && pages.every((page) => allowedIds.has(page.id))) return true;

  if (pages.length > 0) {
    if (!pages.every((page) => FILE_LIKE_KINDS.has(page.kind))) return false;
    const restricted = await pageAccess.restrictedPageIds(space);

    if (pages.some((page) => restricted.has(page.id))) return false;
  }

  for (const batch of sourceBatches) {
    if (await anyReferences(await batch(), relPath)) return true;
  }

  // A file the index resolved BY NAME (`![[diagram.png]]` found in `attachments/`) is not the path as written in the
  // page, yet the page does reference it: the index's resolved target of a page of the set counts too.
  if (allowedIds.size > 0) {
    const rows = await query<{ n: number }>(
      `SELECT 1 AS n FROM page_links WHERE source_page_id = ANY($1::text[]) AND target_path = $2 AND kind IN ('asset', 'page') LIMIT 1`,
      [[...allowedIds], relPath],
    );

    if (rows.length > 0) return true;
  }

  return false;
}

/** Share-token caller: the share's own pages, and what those pages reference (module doc). */
export async function shareMayReadFile(scope: ShareScope, space: string, relPath: string): Promise<boolean> {
  if (scope.root.space !== space) return false;
  const batches: Array<() => Promise<Iterable<PageSource>> | Iterable<PageSource>> = [() => scope.collected.pages.map((p) => p.entry)];

  // Past the 200-page export cap, `ids` keeps members `pages` no longer lists.
  if (scope.collected.ids.size > scope.collected.pages.length) {
    batches.push(async () => {
      const listed = new Set(scope.collected.pages.map((p) => p.entry.id));

      return (await storage.listEntries(space)).filter((e) => scope.collected.ids.has(e.id) && !listed.has(e.id));
    });
  }

  return mayReadFromPageSet(space, relPath, scope.collected.ids, batches);
}

/**
 * Anonymous caller on a published space (public sites): the same rule as a
 * share, with the space's public pages (publicSites.publicReadablePageIds —
 * no restricted page, no `.agent/**`, no `_templates/`) as the set. False for
 * a space that is not public.
 */
export async function publicMayReadFile(space: string, relPath: string): Promise<boolean> {
  if (!(await getPublicSpace(space))) return false;
  const allowed = await publicReadablePageIds(space);

  // A light listing (no page bodies): this runs once per image of a public page.
  const sources = async (): Promise<PageSource[]> => {

    const rows = await query<{ id: string; path: string; kind: PageKind }>('SELECT id, path, kind FROM pages_index WHERE space_slug = $1', [space]);

    return rows.filter((row) => allowed.has(row.id)).map((row) => ({ id: row.id, space, relPath: row.path, kind: row.kind }));
  };

  return mayReadFromPageSet(space, relPath, allowed, [sources]);
}

/** Session caller: throws (401/403/404) unless the user may read this file (module doc). */
export async function requireSessionFileAccess(request: FastifyRequest, space: string, relPath: string): Promise<void> {
  const user = request.authUser!;

  // A person with no role on the space (ADR 0038) reads a file only through a page they can read: the page itself,
  // or a file one of those pages references. Everything else is the same 404 as an unknown path.
  if (!(await session.effectiveRole(user, space))) {
    await session.requireReadableSpace(request, space);
    const allowed = await session.readablePageIds(user, space);
    const sources = async () => (await storage.listEntries(space)).filter((entry) => allowed.has(entry.id));

    if (!(await mayReadFromPageSet(space, relPath, allowed, [sources]))) authorization.missing();

    return;
  }

  await session.requireSpaceRole(request, space, 'viewer');

  const pages = await pagesAt(space, relPath);

  if (pages.length > 0) {
    for (const page of pages) await session.requirePageRole(request, page.id, 'viewer');

    return;
  }

  const hidden = await pageAccess.hiddenPages(user, space, await session.canAdministerSpace(user, space));

  if (hidden.length === 0) return;

  const hiddenSources = hidden.map((page) => ({ ...page, space, relPath: page.path }));

  if (!(await anyReferences(hiddenSources, relPath))) return;

  // Also shown on a page this user CAN open? Then it is theirs as well.
  const hiddenIds = new Set(hidden.map((page) => page.id));
  const readable = (await storage.listEntries(space)).filter((e) => !hiddenIds.has(e.id));

  if (await anyReferences(readable, relPath)) return;
  throw forbidden('this file belongs to a page you cannot open');
}

/**
 * The non-page files of `space` that belong ONLY to the `hidden` pages — the
 * rule `requireSessionFileAccess` applies to one file, asked of all of them at
 * once: a file belongs to the pages that reference it, and is withheld when
 * every page referencing it is hidden. A file shared with a page that is not
 * hidden, or used by nothing, is not in the set. Used by a subtree copy
 * (server/copyScope.ts) to leave a hidden page's private attachments behind.
 */
export async function filesOfHiddenPagesOnly(space: string, hidden: ReadonlyArray<{ id: string; path: string; kind: PageKind }>): Promise<Set<string>> {
  const only = new Set<string>();

  if (hidden.length === 0) return only;

  for (const page of hidden) {
    const source: PageSource = { ...page, space, relPath: page.path };

    for (const ref of await pageReferences(source)) only.add(ref);
  }

  if (only.size === 0) return only;

  const hiddenIds = new Set(hidden.map((page) => page.id));

  for (const entry of await storage.listEntries(space)) {
    if (hiddenIds.has(entry.id)) continue;

    for (const ref of await pageReferences(entry)) only.delete(ref);

    if (only.size === 0) break;
  }

  return only;
}

// ---------------------------------------------------------------------------
async function needsFileReadAudit(req: Awaited<ReturnType<typeof auditRequest>>, space: string, relPath: string): Promise<boolean> {
  const facts = snapshot((await authorization.current()).state);

  if (req.subject.$ !== 'User' || !admin(facts, req.subject.id)) return false;
  const pages = await storage.listEntries(space);
  const now = { ...req, now: Date.now() };
  const allowed = new Set<string>();

  for (const page of pages) {
    if (grantedRole(facts, now, await authorization.id('node', page.id)) >= 1) allowed.add(page.id);
  }

  return !(await mayReadFromPageSet(space, relPath, allowed, [() => pages.filter(page => allowed.has(page.id))]));
}

async function auditFileRead(request: FastifyRequest, space: string, relPath: string): Promise<void> {
  const req = await auditRequest(request);

  if (req.subject.$ !== 'User' || !(await needsFileReadAudit(req, space, relPath))) return;
  await authorization.transaction(async () => {
    if (!(await needsFileReadAudit(req, space, relPath)) || req.subject.$ !== 'User') return;
    const actor = await authorization.external('user', req.subject.id);
    await authorization.transactionClient()!.query("INSERT INTO audit_log(actor_id, action, target, meta) VALUES ($1, 'access.admin_read', $2, $3)", [actor, space, JSON.stringify({ resource: space, path: relPath })]);
  });
}

// Route
// ---------------------------------------------------------------------------

/**
 * Registered by server/index.ts as its own Fastify scope, outside the
 * blanket requireSession hook: a share guest has no session, and this route
 * does its own share-token-or-session check (see index.ts's comment there).
 */
export async function registerFileRoutes(app: FastifyInstance): Promise<void> {
  app.get('/files/:space/*',
    async (request, reply) => {
      const { space, '*': rest } = request.params as { space: string; '*': string };
      const relPath = normalizeFilePath(rest);

      if (!relPath) throw notFound('file');

      const shareToken = queryString(request.query, 'share');

      if (shareToken) {
        const scope = await resolveShareScope(shareToken); // undefined for unknown OR revoked

        if (!scope) return reply.status(401).send({ error: 'invalid or revoked share token' });

        // Decided from the share's page set and its pages' own content alone,
        // before the filesystem is consulted: 403 here says nothing about
        // whether a file outside the grant exists.
        if (!(await shareMayReadFile(scope, space, relPath))) return reply.status(403).send({ error: 'share link does not grant access to this file' });
      } else {
        const identity = await optionalIdentity(request);

        if (identity) {
          await requireSessionFileAccess(request, space, relPath);
        } else if (await getPublicSpace(space)) {
          // No session, but the space is published (public sites): its public
          // pages and the files they reference are open to anyone.
          if (!(await publicMayReadFile(space, relPath))) return reply.status(403).send({ error: 'this file is not part of the public site' });
        } else {
          return reply.status(401).send({ error: 'authentication required' });
        }
      }

      const data = await readStoredFile(space, relPath);

      if (!shareToken && request.authUser) await auditFileRead(request, space, relPath);
      reply.headers(serveHeaders(path.posix.basename(relPath), data));

      return sendBytes(request,reply,data);
    },
  );
}
