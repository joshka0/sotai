import { ulid } from 'ulidx';
import matter from 'gray-matter';
import type { ConfluenceSource, ImportReport } from '../shared/contracts.js';
import * as storage from './storage.js';
import * as assets from './assets.js';
import * as whiteboard from './confluenceWhiteboard.js';
import * as authorizationStore from './authorization/store.js';
import { actorFor } from './authorization/identity.js';
import type * as T from './authz/types.js';
import { effectivePageRole, roleAtLeast } from './auth/session.js';
import { AuthorityLost, asImporter, importer, type ImportCaller } from './markdownImport/commit.js';
import { admitIndexedTree } from './authorization/registration.js';
import { readConfluenceMap, mergeConfluenceMap } from './confluenceMap.js';
import { resolveOrCreateTargetSpace } from './confluenceImportTarget.js';
import { indexNewTextPages } from './content/newTextPages.js';
import { restoreBoardBody, restoreDocBody } from './content/restoreRoom.js';
import { translitSlug } from './translit.js';
import { guessImageMime, relLink, safeDecodeUriComponent, sanitizeFilenameTail } from './confluenceImportHelpers.js';
import { serverText } from './serverText.js';
import { badRequest } from './errors.js';
import type { ImportIdentity } from './confluenceImportJobs.js';
import { sanitizeErrorMessage, setJob } from './importJobs.js';
import { buildAuthHeader, resolveImportTarget, parseConfluenceUrl, resolvePageId, fetchChildren,
  fetchPageContent, fetchAttachments, confluenceGetBinary, MAX_ATTACHMENT_BYTES,
  chooseRootBaseDir, assignPaths, buildTurndownService, convertPageHtml, composePageBody,
  extractConfluenceContentId, extractConfluenceAttachmentName, normalizeUnresolvedConfluenceHref,
  type RawPage, type UploadedAttachment, type PathAssignable, type ResolvedAsset, type PageConversionContext,
} from './confluenceImport.js';

/**
 * The actor of one publication: the initiating credential, authenticated
 * again, with the editor role on the space and on the page it replaces.
 * A caller that lost one of them stops the job (AuthorityLost).
 */
async function publisher(caller: ImportCaller, space: string, replaces?: string): Promise<T.Actor> {
  const identity = await importer(caller, space);

  if (replaces && !roleAtLeast(await effectivePageRole(identity.user, { id: replaces }), 'editor')) throw new AuthorityLost();

  return actorFor(identity.user);
}

async function runWhiteboardImportJob(
  jobId: string,
  source: ConfluenceSource,
  target: whiteboard.WhiteboardTarget,
  auth: { header: string },
  caller: ImportCaller,
  editorIdentity: ImportIdentity,
): Promise<void> {
  const userId = caller.userId;
  await setJob(jobId, { total: 1 });
  const { metadata, document } = await whiteboard.fetchWhiteboard(target, auth.header);
  await setJob(jobId, { currentTitle: metadata.title });

  let spaceSlug = source.targetSpace;

  if (spaceSlug) {
    if (!(await storage.spaceExists(spaceSlug))) throw badRequest(`target space "${spaceSlug}" does not exist`);
  } else {
    const created = await resolveOrCreateTargetSpace(metadata.title, userId);
    spaceSlug = created.slug;
  }

  await setJob(jobId, { targetSpace: spaceSlug });

  const priorMap = await readConfluenceMap(spaceSlug);
  const entryByPath = new Map((await storage.listEntries(spaceSlug)).map((e) => [e.relPath, e]));

  const resolveTarget = (rawUrl: string) => {
    const ref = extractConfluenceContentId(rawUrl);

    if (!ref || ref.kind === 'database') return undefined;
    const rel = priorMap[ref.id];

    return rel ? entryByPath.get(rel) : undefined;
  };

  const converted = whiteboard.whiteboardDocumentToSvg(document, {
    resolveLink: (rawUrl) => {
      const entry = resolveTarget(rawUrl);

      return entry ? `/s/${spaceSlug}/p/${entry.id}` : undefined;
    },
    resolveLinkLabel: (rawUrl) => resolveTarget(rawUrl)?.title,
    linkLegendHeading: serverText('whiteboard.linksHeading', editorIdentity.lang),
  });

  const dir = (source.targetPath ?? '').replace(/^\/+|\/+$/g, '');
  const relPath = `${dir ? `${dir}/` : ''}${translitSlug(metadata.title)}.excalidraw.svg`;
  const existingBoardId = await storage.getEntryIdByExactPath(spaceSlug, relPath);
  const boardId = existingBoardId ?? ulid();
  const text = storage.withBoardId(converted.svg, boardId);

  const actor = await publisher(caller, spaceSlug, existingBoardId ?? undefined);
  await mergeConfluenceMap(spaceSlug, { [target.whiteboardId]: relPath });

  if (existingBoardId) await restoreBoardBody('own', existingBoardId, text);
  await authorizationStore.transaction(async () => {
    if (!existingBoardId) await indexNewTextPages(spaceSlug, [{ id: boardId, relPath, text }]);
    await asImporter(() => admitIndexedTree(actor, spaceSlug));
  });

  await setJob(jobId, { status: 'done', done: 1, boards: 1, currentTitle: null, warnings: converted.warnings, report: { imported: [{ id: boardId, title: metadata.title, url: `/s/${spaceSlug}/p/${boardId}` }], skipped: [], failed: [] } });
}

export async function runImportJob(jobId: string, source: ConfluenceSource, caller: ImportCaller, editorIdentity: ImportIdentity): Promise<void> {
  const userId = caller.userId;
  await setJob(jobId, { status: 'running' });
  const auth = buildAuthHeader(source.auth);

  const importTarget = resolveImportTarget(source.pageUrl, source.auth);

  if (importTarget.kind === 'whiteboard') {
    await runWhiteboardImportJob(jobId, source, importTarget.target, auth, caller, editorIdentity);

    return;
  }

  const parsed = parseConfluenceUrl(source.pageUrl);
  const rootId = await resolvePageId(parsed, auth);

  const report: ImportReport = { imported: [], skipped: [], failed: [] };
  const titles = new Map<string, string>([[rootId, rootId]]);
  const tree = new Map<string, string[]>();

  async function walk(id: string): Promise<void> {
    try {
      const children = source.includeChildren ? await fetchChildren(parsed.base, id, auth) : [];
      tree.set(id, children.map(child => child.id));

      for (const child of children) { titles.set(child.id, child.title); await walk(child.id); }
    } catch (error) {
      if (id === rootId) throw error;
      report.failed.push({ title: titles.get(id) ?? id, reason: sanitizeErrorMessage(error), reasonCode: 'source_failed' });
    }
  }

  await walk(rootId);
  const ids = [...tree.keys()];
  await setJob(jobId, { total: ids.length });

  const pages = new Map<string, RawPage>();
  const attachmentsByPage = new Map<string, UploadedAttachment[]>();

  let doneCount = 0;

  for (const id of ids) {
    let raw: RawPage;

    try { raw = await fetchPageContent(parsed.base, id, auth, tree.get(id) ?? []); }
    catch (error) {
      if (id === rootId) throw error;
      report.failed.push({ title: titles.get(id) ?? id, reason: sanitizeErrorMessage(error), reasonCode: 'source_failed' });
      await setJob(jobId, { report });
      continue;
    }

    pages.set(id, raw);
    await setJob(jobId, { currentTitle: raw.title });

    const attachments = await fetchAttachments(parsed.base, id, auth);
    const uploaded: UploadedAttachment[] = [];

    for (const att of attachments) {
      if (att.fileSize !== null && att.fileSize > MAX_ATTACHMENT_BYTES) continue;

      try {
        const buf = await confluenceGetBinary(parsed.base, att.downloadPath, auth);

        if (buf.length > MAX_ATTACHMENT_BYTES) continue; // no fileSize was reported, and it turned out to be huge
        const mime = att.mediaType || guessImageMime(att.title);
        const stored = await assets.putAsset(buf, { mime, filename: att.title }, null);
        uploaded.push({ filenameTail: sanitizeFilenameTail(att.title), filename: att.title, url: stored.url, isImage: mime.startsWith('image/') });
      } catch {
      }
    }

    attachmentsByPage.set(id, uploaded);

    doneCount += 1;
    await setJob(jobId, { done: doneCount });
  }

  const root = pages.get(rootId);

  if (!root) throw new Error('root page fetch failed');

  let spaceSlug = source.targetSpace;

  if (spaceSlug) {
    if (!(await storage.spaceExists(spaceSlug))) throw badRequest(`target space "${spaceSlug}" does not exist`);
  } else {
    const created = await resolveOrCreateTargetSpace(root.title, userId);
    spaceSlug = created.slug;
  }

  await setJob(jobId, { targetSpace: spaceSlug });


  const pathAssignable = new Map<string, PathAssignable>(
    [...pages.values()].map((p) => [p.id, { id: p.id, title: p.title, children: p.children }]),
  );

  const priorMap = await readConfluenceMap(spaceSlug);
  const rootBaseDir = await chooseRootBaseDir(spaceSlug, source.targetPath, rootId, root.title, priorMap);
  const relPaths = assignPaths(rootId, pathAssignable, rootBaseDir);

  const allAttachmentsByTail = new Map<string, (UploadedAttachment & { pageId: string })[]>();

  for (const [pageId, uploaded] of attachmentsByPage) {
    for (const att of uploaded) {
      const list = allAttachmentsByTail.get(att.filenameTail) ?? [];
      list.push({ ...att, pageId });
      allAttachmentsByTail.set(att.filenameTail, list);
    }
  }

  const td = buildTurndownService();

  for (const [id, page] of pages) {
    const relPath = relPaths.get(id);

    if (!relPath) { report.skipped.push({ title: page.title, reason: 'The parent page could not be imported.', reasonCode: 'parent_failed' }); continue; }

    try {

    const pickAttachment = (tail: string): UploadedAttachment | undefined => {
      const candidates = allAttachmentsByTail.get(tail);

      if (!candidates?.length) return undefined;

      return candidates.find((c) => c.pageId === id) ?? candidates[0];
    };

    const resolveAsset = (url: string): ResolvedAsset | undefined => {
      const name = extractConfluenceAttachmentName(url);
      const hit = name ? pickAttachment(sanitizeFilenameTail(name)) : undefined;

      return hit ? { url: hit.url, filename: hit.filename, isImage: hit.isImage } : undefined;
    };

    const ctx: PageConversionContext = {
      storageXml: page.storageXml,
      resolveLink: (href) => {
        const ref = extractConfluenceContentId(href);

        if (!ref || ref.kind === 'database') return undefined; // databases are never imported
        const targetRel = relPaths.get(ref.id) ?? priorMap[ref.id];

        if (!targetRel) return normalizeUnresolvedConfluenceHref(href, parsed.base);

        return relLink(relPath, targetRel);
      },
      resolveImage: (src) => {
        const tail = sanitizeFilenameTail(safeDecodeUriComponent(src.split('?')[0].split('/').pop() || ''));
        const hit = pickAttachment(tail);

        return hit?.isImage ? hit.url : undefined;
      },
      resolveAsset,
    };

    const md = convertPageHtml(td, page.exportHtml, ctx);
    const siblings = page.parentId ? (pages.get(page.parentId)?.children ?? []).filter((k) => pages.has(k)) : [];
    const order = siblings.indexOf(id);

    const existingId = (await storage.getEntryIdByExactPath(spaceSlug, relPath)) ?? undefined;
    const actor = await publisher(caller, spaceSlug, existingId);
    const pageId = existingId ?? ulid();
    const fm: Record<string, unknown> = { id: pageId };

    if (order >= 0) fm.order = (order + 1) * 10;

    const body = composePageBody(page.title, md, editorIdentity.lang);
    const out = matter.stringify(body, fm);

    if (await storage.getEntryIdByExactPath(spaceSlug, relPath)) await restoreDocBody('own', pageId, out);
    await authorizationStore.transaction(async () => {
      if (!(await storage.getEntryIdByExactPath(spaceSlug, relPath))) await indexNewTextPages(spaceSlug, [{ id: pageId, relPath, text: out, title: page.title }]);
      await asImporter(() => admitIndexedTree(actor, spaceSlug, new Set([pageId])));
      await mergeConfluenceMap(spaceSlug, { [id]: relPath });
    });
    report.imported.push({ id: pageId, title: page.title, url: `/s/${spaceSlug}/p/${pageId}` });
    } catch (error) {
      if (error instanceof AuthorityLost) throw error;
      report.failed.push({ title: page.title, reason: sanitizeErrorMessage(error), reasonCode: 'source_failed' });
    }

    await setJob(jobId, { report });
  }

  await setJob(jobId, { status: 'done', currentTitle: null, report });
}
